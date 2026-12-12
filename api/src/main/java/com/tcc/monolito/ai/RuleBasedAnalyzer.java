package com.tcc.monolito.ai;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

/**
 * Análise determinística usada como contingência quando a LLM está
 * indisponível ou devolve uma saída inválida. Aplica os mesmos critérios
 * descritos na instrução enviada ao modelo (ver AnalyticsService).
 */
@Component
public class RuleBasedAnalyzer {

    public AnalysisResult analyze(FinancialContext ctx) {
        AnalysisResult.NivelRisco risco = classificarRisco(ctx);
        List<AnalysisResult.Anomalia> anomalias = detectarAnomalias(ctx);
        String justificativa = switch (risco) {
            case ALTO -> "As despesas do mês estão próximas ou acima das receitas.";
            case MEDIO -> "As despesas já consomem boa parte das receitas ou algum orçamento foi ultrapassado.";
            case BAIXO -> "As despesas do mês estão sob controle em relação às receitas.";
        };
        List<String> recomendacoes = new ArrayList<>();
        if (risco != AnalysisResult.NivelRisco.BAIXO) {
            recomendacoes.add("Revise as despesas das categorias com maior gasto neste mês.");
        }
        if (!anomalias.isEmpty()) {
            recomendacoes.add("Confira os lançamentos marcados como fora do padrão.");
        }
        return new AnalysisResult(risco, justificativa, anomalias, recomendacoes);
    }

    static AnalysisResult.NivelRisco classificarRisco(FinancialContext ctx) {
        boolean orcamentoEstourado = ctx.orcamentos().stream().anyMatch(FinancialContext.OrcamentoResumo::estourado);
        Integer c = ctx.comprometimentoPercentual();
        if (c == null) {
            // Sem receitas no mês: qualquer despesa já é risco alto.
            return ctx.despesasDoMes().signum() > 0 ? AnalysisResult.NivelRisco.ALTO : AnalysisResult.NivelRisco.BAIXO;
        }
        if (c > 95) {
            return AnalysisResult.NivelRisco.ALTO;
        }
        if (c > 70 || orcamentoEstourado) {
            return AnalysisResult.NivelRisco.MEDIO;
        }
        return AnalysisResult.NivelRisco.BAIXO;
    }

    static List<AnalysisResult.Anomalia> detectarAnomalias(FinancialContext ctx) {
        Map<String, FinancialContext.CategoriaResumo> porCategoria = ctx.despesasPorCategoria().stream()
            .collect(Collectors.toMap(FinancialContext.CategoriaResumo::categoria, c -> c, (a, b) -> a));
        BigDecimal limiteSemHistorico = ctx.receitasDoMes().multiply(new BigDecimal("0.30"));
        List<AnalysisResult.Anomalia> anomalias = new ArrayList<>();
        for (FinancialContext.LancamentoResumo l : ctx.lancamentosDoMes()) {
            if (!"DESPESA".equals(l.tipo())) {
                continue;
            }
            FinancialContext.CategoriaResumo cat = porCategoria.get(l.categoria());
            BigDecimal media = cat == null ? null : cat.mediaHistoricaPorLancamento();
            if (media != null && l.valor().compareTo(media.multiply(BigDecimal.valueOf(3))) >= 0) {
                anomalias.add(new AnalysisResult.Anomalia(l.id(), l.categoria(), l.valor(),
                    "Valor ao menos 3 vezes maior que a média histórica da categoria."));
            } else if (media == null && limiteSemHistorico.signum() > 0 && l.valor().compareTo(limiteSemHistorico) >= 0) {
                anomalias.add(new AnalysisResult.Anomalia(l.id(), l.categoria(), l.valor(),
                    "Despesa alta em categoria sem histórico recente."));
            }
        }
        return anomalias;
    }
}
