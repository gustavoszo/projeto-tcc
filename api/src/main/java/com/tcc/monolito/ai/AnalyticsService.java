package com.tcc.monolito.ai;

import java.time.Instant;
import java.time.YearMonth;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;

import com.tcc.monolito.dto.CategorySuggestionDto;
import com.tcc.monolito.entity.Category;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.service.CategoryService;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import tools.jackson.databind.ObjectMapper;

/**
 * Módulo analítico: classificação de risco orçamentário e detecção de
 * despesas fora do padrão via LLM com saída estruturada (JSON).
 * Fluxo de falhas: resposta inválida → nova tentativa → análise por regras.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AnalyticsService {

    static final int MAX_TENTATIVAS = 2;

    static final String SYSTEM = """
        Você é o módulo analítico de um aplicativo de finanças pessoais. Analise o JSON de contexto \
        financeiro do mês e responda APENAS no formato JSON solicitado, em português do Brasil.

        Critérios de risco (use comprometimentoPercentual = despesas / receitas do mês):
        - ALTO: comprometimento acima de 95%, ou despesas no mês sem nenhuma receita.
        - MEDIO: comprometimento acima de 70% e até 95%, ou algum orçamento com estourado = true.
        - BAIXO: comprometimento até 70% e nenhum orçamento estourado.

        Critérios de despesa fora do padrão (avalie cada item de lancamentosDoMes com tipo DESPESA):
        - valor maior ou igual a 3 vezes a mediaHistoricaPorLancamento da mesma categoria; ou
        - categoria sem histórico (mediaHistoricaPorLancamento nula) e valor maior ou igual a 30% das receitas do mês.
        Use exatamente o id do lançamento em lancamentoId. Não invente lançamentos.

        Exemplo 1 de entrada (resumida): {"receitasDoMes":4000,"despesasDoMes":4200,"comprometimentoPercentual":105,\
        "orcamentos":[],"despesasPorCategoria":[{"categoria":"Mercado","mediaHistoricaPorLancamento":300}],\
        "lancamentosDoMes":[{"id":7,"categoria":"Mercado","tipo":"DESPESA","valor":350}]}
        Saída: {"risco":"ALTO","justificativa":"Você gastou mais do que recebeu neste mês.","anomalias":[],\
        "recomendacoes":["Corte gastos não essenciais até equilibrar as contas."]}

        Exemplo 2 de entrada (resumida): {"receitasDoMes":5000,"despesasDoMes":2500,"comprometimentoPercentual":50,\
        "orcamentos":[],"despesasPorCategoria":[{"categoria":"Lazer","mediaHistoricaPorLancamento":80}],\
        "lancamentosDoMes":[{"id":12,"categoria":"Lazer","tipo":"DESPESA","valor":400}]}
        Saída: {"risco":"BAIXO","justificativa":"Seus gastos usam metade da renda do mês.","anomalias":\
        [{"lancamentoId":12,"categoria":"Lazer","valor":400,"motivo":"Gasto 5 vezes maior que a média da categoria."}],\
        "recomendacoes":["Confira se o gasto de Lazer foi planejado."]}
        """;

    private final AiClient aiClient;
    private final FinancialContextService contextService;
    private final RuleBasedAnalyzer ruleBasedAnalyzer;
    private final CategoryService categoryService;
    private final PiiMasker piiMasker;
    private final ObjectMapper objectMapper;
    private final AnalysisCache cache = new AnalysisCache(java.time.Clock.systemUTC(), java.time.Duration.ofHours(6), 500);

    public record AnalysisResponse(String mes, String origem, int tentativas, Instant geradoEm,
                                   AnalysisResult analise, FinancialContext contexto) {
    }

    public AnalysisResponse analyze(User user, YearMonth month) {
        FinancialContext ctx = contextService.build(user, month);
        String contextoJson = objectMapper.writeValueAsString(ctx);
        String chaveCache = AnalysisCache.chave(user.getId(), month.toString(), contextoJson);
        var emCache = cache.buscar(chaveCache);
        if (emCache.isPresent()) {
            return emCache.get();
        }
        String userPrompt = "Contexto financeiro do mês:\n" + contextoJson;

        for (int tentativa = 1; tentativa <= MAX_TENTATIVAS; tentativa++) {
            try {
                AnalysisResult result = aiClient.structured(SYSTEM, userPrompt, AnalysisResult.class);
                AnalysisResult validado = validate(result, ctx);
                if (validado != null) {
                    AnalysisResponse resposta = new AnalysisResponse(month.toString(), "IA", tentativa, Instant.now(), validado, ctx);
                    // Só a resposta da LLM entra no cache; o plano B por regras é refeito para tentar a LLM de novo.
                    cache.guardar(chaveCache, resposta);
                    return resposta;
                }
                log.warn("Saída da LLM inválida na tentativa {}", tentativa);
            } catch (AiUnavailableException e) {
                log.warn("LLM indisponível na tentativa {}: {}", tentativa, e.getMessage());
            } catch (RuntimeException e) {
                // JSON malformado ou fora do esquema
                log.warn("Falha ao converter a saída da LLM na tentativa {}: {}", tentativa, e.getMessage());
            }
        }
        return new AnalysisResponse(month.toString(), "REGRAS", MAX_TENTATIVAS, Instant.now(),
            ruleBasedAnalyzer.analyze(ctx), ctx);
    }

    /**
     * Rejeita saídas sem nível de risco e remove anomalias que apontem para
     * lançamentos inexistentes ou que não sejam despesas (proteção contra
     * alucinação).
     */
    static AnalysisResult validate(AnalysisResult result, FinancialContext ctx) {
        if (result == null || result.risco() == null) {
            return null;
        }
        Set<Long> despesas = ctx.lancamentosDoMes().stream()
            .filter(l -> "DESPESA".equals(l.tipo()))
            .map(FinancialContext.LancamentoResumo::id)
            .collect(Collectors.toSet());
        List<AnalysisResult.Anomalia> anomalias = result.anomalias() == null ? List.of()
            : result.anomalias().stream()
                .filter(a -> a != null && a.lancamentoId() != null && despesas.contains(a.lancamentoId()))
                .collect(Collectors.toMap(AnalysisResult.Anomalia::lancamentoId, a -> a, (a, b) -> a))
                .values().stream().toList();
        List<String> recomendacoes = result.recomendacoes() == null ? List.of()
            : result.recomendacoes().stream().limit(3).toList();
        String justificativa = result.justificativa() == null ? "" : result.justificativa();
        return new AnalysisResult(result.risco(), justificativa, anomalias, recomendacoes);
    }

    /** Categorização automática: sugere a categoria de um lançamento a partir da descrição. */
    public CategorySuggestionDto suggestCategory(User user, String description) {
        List<Category> categorias = categoryService.findVisibleForUser(user);
        if (categorias.isEmpty()) {
            return new CategorySuggestionDto(null, null, "REGRAS");
        }
        String lista = categorias.stream()
            .map(c -> c.getId() + " = " + c.getName() + " (" + c.getType().name() + ")")
            .collect(Collectors.joining("\n"));
        String system = "Escolha a categoria mais adequada para um lançamento financeiro. "
            + "Responda apenas com o JSON pedido, usando um dos ids da lista. Categorias:\n" + lista;
        try {
            CategorySuggestionDto.LlmChoice choice = aiClient.structured(system,
                "Descrição do lançamento: " + piiMasker.mask(description), CategorySuggestionDto.LlmChoice.class);
            return categorias.stream()
                .filter(c -> c.getId().equals(choice.categoriaId()))
                .findFirst()
                .map(c -> new CategorySuggestionDto(c.getId(), c.getName(), "IA"))
                .orElse(new CategorySuggestionDto(null, null, "IA"));
        } catch (RuntimeException e) {
            return new CategorySuggestionDto(null, null, "REGRAS");
        }
    }
}
