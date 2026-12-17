package com.tcc.monolito.config;

import java.time.Clock;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Component;

import com.tcc.monolito.exception.TooManyRequestsException;

/**
 * Limitador de requisições em memória, por chave, com janela deslizante.
 * Protege o login contra tentativa repetida de senha e o chat contra uso
 * excessivo da LLM (que tem custo). Como roda em memória, vale por instância
 * da API; com mais de uma instância o limite efetivo seria multiplicado.
 */
@Component
public class RateLimiter {

    private final Clock clock;
    private final Map<String, Deque<Long>> acessos = new ConcurrentHashMap<>();

    public RateLimiter() {
        this(Clock.systemUTC());
    }

    RateLimiter(Clock clock) {
        this.clock = clock;
    }

    /** Registra um acesso; lança 429 se a chave já atingiu o máximo na janela. */
    public void check(String chave, int maximo, Duration janela, String mensagem) {
        long agora = clock.millis();
        long inicio = agora - janela.toMillis();
        Deque<Long> fila = acessos.computeIfAbsent(chave, k -> new ArrayDeque<>());
        synchronized (fila) {
            for (Iterator<Long> it = fila.iterator(); it.hasNext() && it.next() <= inicio; ) {
                it.remove();
            }
            if (fila.size() >= maximo) {
                throw new TooManyRequestsException(mensagem);
            }
            fila.addLast(agora);
        }
        if (acessos.size() > 10_000) {
            limpar(inicio);
        }
    }

    private void limpar(long inicio) {
        acessos.entrySet().removeIf(e -> {
            synchronized (e.getValue()) {
                return e.getValue().isEmpty() || e.getValue().peekLast() <= inicio;
            }
        });
    }
}
