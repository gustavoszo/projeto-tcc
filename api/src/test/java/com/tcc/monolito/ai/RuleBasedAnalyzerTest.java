package com.tcc.monolito.ai;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;

class RuleBasedAnalyzerTest {

    private static FinancialContext ctx(String receitas, String despesas, Integer comp,
                                        List<FinancialContext.OrcamentoResumo> orc,
                                        List<FinancialContext.CategoriaResumo> cats,
                                        List<FinancialContext.LancamentoResumo> lancs) {
        return new FinancialContext("2026-11", new BigDecimal(receitas), new BigDecimal(despesas),
            new BigDecimal(receitas).subtract(new BigDecimal(despesas)), BigDecimal.ZERO, BigDecimal.ZERO, comp, cats, orc, lancs);
    }

    @Test
    void classificaRisco() {
        assertThat(RuleBasedAnalyzer.classificarRisco(ctx("1000", "500", 50, List.of(), List.of(), List.of())))
            .isEqualTo(AnalysisResult.NivelRisco.BAIXO);
        assertThat(RuleBasedAnalyzer.classificarRisco(ctx("1000", "800", 80, List.of(), List.of(), List.of())))
            .isEqualTo(AnalysisResult.NivelRisco.MEDIO);
        assertThat(RuleBasedAnalyzer.classificarRisco(ctx("1000", "990", 99, List.of(), List.of(), List.of())))
            .isEqualTo(AnalysisResult.NivelRisco.ALTO);
        assertThat(RuleBasedAnalyzer.classificarRisco(ctx("0", "100", null, List.of(), List.of(), List.of())))
            .isEqualTo(AnalysisResult.NivelRisco.ALTO);
    }

    @Test
    void orcamentoEstourado_elevaParaMedio() {
        var orc = List.of(new FinancialContext.OrcamentoResumo("Lazer", new BigDecimal("100"), new BigDecimal("150"), true));
        assertThat(RuleBasedAnalyzer.classificarRisco(ctx("1000", "300", 30, orc, List.of(), List.of())))
            .isEqualTo(AnalysisResult.NivelRisco.MEDIO);
    }

    @Test
    void detectaDespesaTresVezesAcimaDaMedia() {
        var cats = List.of(new FinancialContext.CategoriaResumo("Lazer", new BigDecimal("500"), new BigDecimal("100"), 6));
        var lancs = List.of(
            new FinancialContext.LancamentoResumo(1L, LocalDate.now(), "Lazer", "DESPESA", new BigDecimal("90")),
            new FinancialContext.LancamentoResumo(2L, LocalDate.now(), "Lazer", "DESPESA", new BigDecimal("410")));
        var anomalias = RuleBasedAnalyzer.detectarAnomalias(ctx("3000", "500", 17, List.of(), cats, lancs));
        assertThat(anomalias).extracting(AnalysisResult.Anomalia::lancamentoId).containsExactly(2L);
    }

    @Test
    void detectaDespesaAltaSemHistorico() {
        var cats = List.of(new FinancialContext.CategoriaResumo("Viagem", new BigDecimal("1200"), null, 0));
        var lancs = List.of(new FinancialContext.LancamentoResumo(5L, LocalDate.now(), "Viagem", "DESPESA", new BigDecimal("1200")));
        assertThat(RuleBasedAnalyzer.detectarAnomalias(ctx("3000", "1200", 40, List.of(), cats, lancs))).hasSize(1);
    }
}
