package com.tcc.monolito.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;

import com.tcc.monolito.exception.TooManyRequestsException;

class RateLimiterTest {

    /** Relógio que só anda quando o teste manda. */
    static class RelogioManual extends Clock {
        long agora = 1_000_000L;
        @Override public java.time.ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zone) { return this; }
        @Override public Instant instant() { return Instant.ofEpochMilli(agora); }
    }

    private static final Duration MINUTO = Duration.ofMinutes(1);

    @Test
    void bloqueiaDepoisDoLimite() {
        RateLimiter limiter = new RateLimiter(new RelogioManual());
        for (int i = 0; i < 5; i++) {
            limiter.check("login:a@a.com", 5, MINUTO, "x");
        }
        assertThatThrownBy(() -> limiter.check("login:a@a.com", 5, MINUTO, "Muitas tentativas"))
            .isInstanceOf(TooManyRequestsException.class)
            .hasMessage("Muitas tentativas");
    }

    @Test
    void chavesDiferentesNaoSeAfetam() {
        RateLimiter limiter = new RateLimiter(new RelogioManual());
        for (int i = 0; i < 5; i++) {
            limiter.check("login:a@a.com", 5, MINUTO, "x");
        }
        limiter.check("login:b@b.com", 5, MINUTO, "x"); // não lança
    }

    @Test
    void liberaDepoisQueAJanelaPassa() {
        RelogioManual relogio = new RelogioManual();
        RateLimiter limiter = new RateLimiter(relogio);
        for (int i = 0; i < 5; i++) {
            limiter.check("k", 5, MINUTO, "x");
        }
        relogio.agora += 61_000;
        limiter.check("k", 5, MINUTO, "x");
        assertThat(true).isTrue();
    }
}
