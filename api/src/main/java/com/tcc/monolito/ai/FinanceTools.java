package com.tcc.monolito.ai;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.List;

import org.springframework.ai.chat.model.ToolContext;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.stereotype.Component;

import com.tcc.monolito.dto.BudgetResponseDto;
import com.tcc.monolito.dto.TransactionRequestDto;
import com.tcc.monolito.entity.Category;
import com.tcc.monolito.entity.Transaction;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.repository.UserRepository;
import com.tcc.monolito.service.BudgetService;
import com.tcc.monolito.service.CategoryService;
import com.tcc.monolito.service.TransactionService;

import lombok.RequiredArgsConstructor;

/**
 * Ferramentas (function calling) que o assistente pode acionar. O usuário
 * nunca é informado pelo modelo: o id vem do {@link ToolContext}, preenchido
 * pelo servidor a partir do JWT. Assim a LLM só enxerga e altera dados do
 * próprio usuário autenticado, sem acesso direto ao banco.
 */
@Component
@RequiredArgsConstructor
public class FinanceTools {

    public static final String CTX_USER_ID = "userId";
    public static final String CTX_ACTIONS = "acoes";

    private final UserRepository userRepository;
    private final CategoryService categoryService;
    private final TransactionService transactionService;
    private final BudgetService budgetService;
    private final FinancialContextService contextService;
    private final PiiMasker piiMasker;

    public record CategoriaInfo(Long id, String nome, String tipo) {
    }

    public record LancamentoInfo(Long id, LocalDate data, String categoria, String tipo, BigDecimal valor, String descricao) {
    }

    public record OrcamentoInfo(String categoria, BigDecimal limite, BigDecimal gastoAtual) {
    }

    @Tool(description = "Retorna o resumo financeiro do usuário em um mês: receitas, despesas, saldo, "
        + "comprometimento da renda, despesas por categoria e orçamentos. Use para perguntas sobre saldo e gastos.")
    public FinancialContext consultarResumoFinanceiro(
            @ToolParam(description = "Mês no formato AAAA-MM. Se omitido, usa o mês atual.", required = false) String mes,
            ToolContext toolContext) {
        return contextService.build(user(toolContext), parseMonth(mes));
    }

    @Tool(description = "Lista os lançamentos mais recentes do usuário (data, categoria, tipo, valor e descrição).")
    public List<LancamentoInfo> listarLancamentosRecentes(
            @ToolParam(description = "Quantidade de lançamentos, de 1 a 20.", required = false) Integer quantidade,
            ToolContext toolContext) {
        int limite = quantidade == null ? 10 : Math.max(1, Math.min(20, quantidade));
        return transactionService.findByUser(user(toolContext)).stream()
            .limit(limite)
            .map(t -> new LancamentoInfo(t.id(), t.date(), nomeCategoria(t.categoryId()), t.type().name(),
                t.value(), piiMasker.mask(t.description())))
            .toList();
    }

    @Tool(description = "Lista as categorias de receita e despesa disponíveis para o usuário, com seus ids.")
    public List<CategoriaInfo> listarCategorias(ToolContext toolContext) {
        return categoryService.findVisibleForUser(user(toolContext)).stream()
            .map(c -> new CategoriaInfo(c.getId(), c.getName(), c.getType().name()))
            .toList();
    }

    @Tool(description = "Lista os orçamentos do usuário em um mês, com o limite e o gasto atual de cada categoria.")
    public List<OrcamentoInfo> consultarOrcamentos(
            @ToolParam(description = "Mês no formato AAAA-MM. Se omitido, usa o mês atual.", required = false) String mes,
            ToolContext toolContext) {
        YearMonth ym = parseMonth(mes);
        List<BudgetResponseDto> budgets = budgetService.findByUserAndPeriod(user(toolContext), ym.getMonthValue(), ym.getYear());
        return budgets.stream().map(b -> new OrcamentoInfo(b.categoryName(), b.limitValue(), b.currentSpent())).toList();
    }

    @Tool(description = "Registra um novo lançamento (receita ou despesa) para o usuário. "
        + "Use SOMENTE quando o usuário pedir explicitamente para registrar, anotar ou lançar um valor. "
        + "Consulte listarCategorias antes para obter o categoriaId correto.")
    public String registrarLancamento(
            @ToolParam(description = "Id da categoria (obtido em listarCategorias).") Long categoriaId,
            @ToolParam(description = "Valor positivo em reais, com ponto decimal. Ex.: 45.90") BigDecimal valor,
            @ToolParam(description = "Descrição curta do lançamento, até 120 caracteres.") String descricao,
            @ToolParam(description = "Data no formato AAAA-MM-DD. Se omitida, usa hoje.", required = false) String data,
            ToolContext toolContext) {
        if (valor == null || valor.signum() <= 0) {
            return "Não registrado: o valor precisa ser maior que zero.";
        }
        String texto = descricao == null || descricao.isBlank() ? "Lançamento via assistente" : piiMasker.mask(descricao.trim());
        if (texto.length() > 120) {
            texto = texto.substring(0, 120);
        }
        LocalDate dia = null;
        if (data != null && !data.isBlank()) {
            try {
                dia = LocalDate.parse(data);
            } catch (DateTimeParseException e) {
                return "Não registrado: data inválida, use AAAA-MM-DD.";
            }
            if (dia.isAfter(LocalDate.now())) {
                return "Não registrado: a data não pode estar no futuro.";
            }
        }
        try {
            Transaction t = transactionService.save(new TransactionRequestDto(categoriaId, texto, valor, dia), user(toolContext));
            registrarAcao(toolContext, "TRANSACAO_CRIADA:" + t.getId());
            return "Lançamento registrado: id " + t.getId() + ", " + t.getType().name() + " de R$ " + t.getValue()
                + " em " + t.getCategory().getName() + " na data " + t.getDate() + ".";
        } catch (RuntimeException e) {
            return "Não registrado: " + e.getMessage();
        }
    }

    private User user(ToolContext toolContext) {
        Object id = toolContext.getContext().get(CTX_USER_ID);
        if (!(id instanceof Long userId)) {
            throw new IllegalStateException("Contexto da ferramenta sem usuário autenticado.");
        }
        return userRepository.findById(userId)
            .orElseThrow(() -> new IllegalStateException("Usuário não encontrado."));
    }

    @SuppressWarnings("unchecked")
    private static void registrarAcao(ToolContext toolContext, String acao) {
        Object acoes = toolContext.getContext().get(CTX_ACTIONS);
        if (acoes instanceof List<?> lista) {
            ((List<String>) lista).add(acao);
        }
    }

    private String nomeCategoria(Long categoryId) {
        try {
            Category c = categoryService.findById(categoryId);
            return c.getName();
        } catch (RuntimeException e) {
            return "?";
        }
    }

    private static YearMonth parseMonth(String mes) {
        if (mes == null || mes.isBlank()) {
            return YearMonth.now();
        }
        try {
            return YearMonth.parse(mes.trim());
        } catch (DateTimeParseException e) {
            return YearMonth.now();
        }
    }
}
