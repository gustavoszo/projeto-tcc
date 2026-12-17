package com.tcc.monolito.ai;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;

class AnalyticsServiceValidationTest {

    private final FinancialContext ctx = new FinancialContext("2026-11", new BigDecimal("1000"), new BigDecimal("300"),
        new BigDecimal("700"), BigDecimal.ZERO, BigDecimal.ZERO, 30, List.of(), List.of(),
        List.of(new FinancialContext.LancamentoResumo(1L, LocalDate.now(), "Salário", "RECEITA", new BigDecimal("1000")),
                new FinancialContext.LancamentoResumo(2L, LocalDate.now(), "Lazer", "DESPESA", new BigDecimal("300"))));

    @Test
    void rejeitaSaidaSemRisco() {
        assertThat(AnalyticsService.validate(new AnalysisResult(null, "x", List.of(), List.of()), ctx)).isNull();
        assertThat(AnalyticsService.validate(null, ctx)).isNull();
    }

    @Test
    void removeAnomaliasInexistentesOuQueNaoSaoDespesa() {
        var r = new AnalysisResult(AnalysisResult.NivelRisco.BAIXO, "ok", List.of(
            new AnalysisResult.Anomalia(2L, "Lazer", null, "a"),
            new AnalysisResult.Anomalia(2L, "Lazer", null, "duplicada"),
            new AnalysisResult.Anomalia(1L, "Salário", null, "é receita"),
            new AnalysisResult.Anomalia(99L, "X", null, "inventada")), null);
        var v = AnalyticsService.validate(r, ctx);
        assertThat(v.anomalias()).extracting(AnalysisResult.Anomalia::lancamentoId).containsExactly(2L);
        assertThat(v.recomendacoes()).isEmpty();
    }

    @Test
    void limitaRecomendacoesATres() {
        var r = new AnalysisResult(AnalysisResult.NivelRisco.MEDIO, null, null, List.of("a", "b", "c", "d"));
        assertThat(AnalyticsService.validate(r, ctx).recomendacoes()).hasSize(3);
    }
}
