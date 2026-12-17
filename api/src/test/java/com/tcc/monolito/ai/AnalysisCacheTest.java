package com.tcc.monolito.ai;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;

class AnalysisCacheTest {

    static class RelogioManual extends Clock {
        long agora = 0;
        @Override public java.time.ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zone) { return this; }
        @Override public Instant instant() { return Instant.ofEpochMilli(agora); }
    }

    private static AnalyticsService.AnalysisResponse resposta(String mes) {
        return new AnalyticsService.AnalysisResponse(mes, "IA", 1, Instant.EPOCH, null, null);
    }

    @Test
    void chaveMudaQuandoOContextoMuda() {
        String a = AnalysisCache.chave(1L, "2026-12", "{\"despesas\":100}");
        assertThat(a).isEqualTo(AnalysisCache.chave(1L, "2026-12", "{\"despesas\":100}"));
        assertThat(a).isNotEqualTo(AnalysisCache.chave(1L, "2026-12", "{\"despesas\":101}"));
        assertThat(a).isNotEqualTo(AnalysisCache.chave(2L, "2026-12", "{\"despesas\":100}"));
        assertThat(a).isNotEqualTo(AnalysisCache.chave(1L, "2026-11", "{\"despesas\":100}"));
    }

    @Test
    void devolveEntradaAteExpirar() {
        RelogioManual relogio = new RelogioManual();
        AnalysisCache cache = new AnalysisCache(relogio, Duration.ofHours(1), 10);
        cache.guardar("k", resposta("2026-12"));
        assertThat(cache.buscar("k")).isPresent();
        relogio.agora += Duration.ofMinutes(61).toMillis();
        assertThat(cache.buscar("k")).isEmpty();
    }

    @Test
    void descartaAMaisAntigaQuandoPassaDaCapacidade() {
        AnalysisCache cache = new AnalysisCache(new RelogioManual(), Duration.ofHours(1), 2);
        cache.guardar("a", resposta("a"));
        cache.guardar("b", resposta("b"));
        cache.guardar("c", resposta("c"));
        assertThat(cache.buscar("a")).isEmpty();
        assertThat(cache.buscar("c")).isPresent();
    }
}
