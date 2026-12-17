package com.tcc.monolito.ai;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.tcc.monolito.dto.BudgetResponseDto;
import com.tcc.monolito.entity.Transaction;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.enums.TransactionType;
import com.tcc.monolito.repository.TransactionRepository;
import com.tcc.monolito.service.BudgetService;
import com.tcc.monolito.service.GoalService;

import lombok.RequiredArgsConstructor;

/**
 * Monta o contexto financeiro minimizado de um usuário para um mês.
 * Os cálculos são feitos no servidor (determinísticos); a LLM recebe os
 * números prontos e não precisa fazer contas sobre dados brutos, o que reduz
 * o risco de "alucinação matemática".
 */
@Service
@RequiredArgsConstructor
public class FinancialContextService {

    private static final int MESES_DE_HISTORICO = 3;

    private final TransactionRepository transactionRepository;
    private final BudgetService budgetService;
    private final GoalService goalService;

    @Transactional(readOnly = true)
    public FinancialContext build(User user, YearMonth month) {
        LocalDate inicio = month.atDay(1);
        LocalDate fim = month.atEndOfMonth();
        LocalDate inicioHistorico = month.minusMonths(MESES_DE_HISTORICO).atDay(1);

        List<Transaction> doMes = transactionRepository.findByUserIdAndDateBetweenOrderByDateAsc(user.getId(), inicio, fim);
        List<Transaction> historico = transactionRepository.findByUserIdAndDateBetweenOrderByDateAsc(
            user.getId(), inicioHistorico, inicio.minusDays(1));

        BigDecimal receitas = soma(doMes, TransactionType.INCOME);
        BigDecimal despesas = soma(doMes, TransactionType.EXPENSE);
        // Mesma regra da tela de Lançamentos e das metas: só o que já aconteceu
        // (parcelas futuras ficam de fora) e descontando o que está guardado.
        BigDecimal saldoDisponivel = goalService.availableBalance(user.getId());
        BigDecimal guardadoEmMetas = goalService.totalSaved(user.getId());

        Integer comprometimento = receitas.signum() > 0
            ? despesas.multiply(BigDecimal.valueOf(100)).divide(receitas, 0, RoundingMode.HALF_UP).intValue()
            : null;

        return new FinancialContext(
            month.toString(),
            receitas,
            despesas,
            receitas.subtract(despesas),
            saldoDisponivel,
            guardadoEmMetas,
            comprometimento,
            porCategoria(doMes, historico),
            orcamentos(user, month),
            doMes.stream()
                .map(t -> new FinancialContext.LancamentoResumo(t.getId(), t.getDate(), t.getCategory().getName(),
                    t.getType() == TransactionType.INCOME ? "RECEITA" : "DESPESA", t.getValue()))
                .toList()
        );
    }

    private List<FinancialContext.CategoriaResumo> porCategoria(List<Transaction> doMes, List<Transaction> historico) {
        Map<String, BigDecimal> totalMes = new LinkedHashMap<>();
        doMes.stream().filter(t -> t.getType() == TransactionType.EXPENSE)
            .forEach(t -> totalMes.merge(t.getCategory().getName(), t.getValue(), BigDecimal::add));

        List<FinancialContext.CategoriaResumo> resultado = new ArrayList<>();
        totalMes.forEach((categoria, total) -> {
            List<BigDecimal> valoresHistoricos = historico.stream()
                .filter(t -> t.getType() == TransactionType.EXPENSE && t.getCategory().getName().equals(categoria))
                .map(Transaction::getValue)
                .toList();
            BigDecimal media = valoresHistoricos.isEmpty() ? null
                : valoresHistoricos.stream().reduce(BigDecimal.ZERO, BigDecimal::add)
                    .divide(BigDecimal.valueOf(valoresHistoricos.size()), 2, RoundingMode.HALF_UP);
            resultado.add(new FinancialContext.CategoriaResumo(categoria, total, media, valoresHistoricos.size()));
        });
        resultado.sort(Comparator.comparing(FinancialContext.CategoriaResumo::totalNoMes).reversed());
        return resultado;
    }

    private List<FinancialContext.OrcamentoResumo> orcamentos(User user, YearMonth month) {
        List<BudgetResponseDto> budgets = budgetService.findByUserAndPeriod(user, month.getMonthValue(), month.getYear());
        return budgets.stream()
            .map(b -> new FinancialContext.OrcamentoResumo(b.categoryName(), b.limitValue(), b.currentSpent(),
                b.currentSpent().compareTo(b.limitValue()) > 0))
            .toList();
    }

    private static BigDecimal soma(List<Transaction> transacoes, TransactionType tipo) {
        return transacoes.stream()
            .filter(t -> t.getType() == tipo)
            .map(Transaction::getValue)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
