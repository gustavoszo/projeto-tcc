package com.tcc.monolito.ai;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * Guarda, por pouco tempo, a análise da LLM de um usuário e mês. A chave inclui
 * um hash do contexto financeiro enviado: se o usuário lançar, editar ou apagar
 * qualquer coisa, o hash muda e a análise é gerada de novo. Abrir a aba várias
 * vezes sem mudar nada reaproveita o resultado (menos custo e latência).
 */
class AnalysisCache {

    private record Entrada(AnalyticsService.AnalysisResponse resposta, long criadoEm) {
    }

    private final Clock clock;
    private final Duration validade;
    private final Map<String, Entrada> entradas;

    AnalysisCache(Clock clock, Duration validade, int capacidade) {
        this.clock = clock;
        this.validade = validade;
        this.entradas = new LinkedHashMap<>(16, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, Entrada> eldest) {
                return size() > capacidade;
            }
        };
    }

    static String chave(Long userId, String mes, String contextoJson) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(contextoJson.getBytes(StandardCharsets.UTF_8));
            return userId + ":" + mes + ":" + HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    synchronized Optional<AnalyticsService.AnalysisResponse> buscar(String chave) {
        Entrada e = entradas.get(chave);
        if (e == null) {
            return Optional.empty();
        }
        if (clock.millis() - e.criadoEm() > validade.toMillis()) {
            entradas.remove(chave);
            return Optional.empty();
        }
        return Optional.of(e.resposta());
    }

    synchronized void guardar(String chave, AnalyticsService.AnalysisResponse resposta) {
        entradas.put(chave, new Entrada(resposta, clock.millis()));
    }
}
