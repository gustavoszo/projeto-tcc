package com.tcc.monolito.ai;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.function.Supplier;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.converter.BeanOutputConverter;
import org.springframework.ai.google.genai.GoogleGenAiChatOptions;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;

/**
 * Único ponto de acesso ao modelo de linguagem (Gemini via Spring AI).
 * Centraliza o limite de tempo e a conversão de falhas em
 * {@link AiUnavailableException}, para que os serviços possam responder com
 * uma mensagem de contingência em vez de deixar a requisição pendurada.
 * Nos testes automatizados este componente é substituído por um mock.
 */
@Slf4j
@Component
public class AiClient {

    private final ChatClient chatClient;
    private final Duration timeout;
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();

    public AiClient(ChatClient.Builder builder, @Value("${app.ai.timeout-seconds:30}") long timeoutSeconds) {
        this.chatClient = builder.build();
        this.timeout = Duration.ofSeconds(timeoutSeconds);
    }

    /** Conversa com histórico, ferramentas e contexto de execução das ferramentas. */
    public String converse(String system, List<Message> history, String userMessage,
                           Object tools, Map<String, Object> toolContext) {
        return withTimeout(() -> joinText(chatClient.prompt()
            .system(system)
            .messages(history)
            .user(userMessage)
            .tools(tools)
            .toolContext(toolContext)
            .call()
            .chatResponse()));
    }

    /**
     * Junta o texto de todas as partes da resposta. O Gemini pode fracionar a
     * resposta em várias gerações; ler só a primeira truncava o texto.
     */
    static String joinText(ChatResponse response) {
        if (response == null || response.getResults() == null) {
            return null;
        }
        String text = response.getResults().stream()
            .map(g -> g.getOutput() == null ? null : g.getOutput().getText())
            .filter(Objects::nonNull)
            .collect(Collectors.joining());
        return text.isBlank() ? null : text;
    }

    /**
     * Saída estruturada: o esquema JSON da classe (gerado pelo Spring AI) é
     * anexado ao pedido, o Gemini é instruído a responder em
     * application/json e o texto é convertido de volta para a classe.
     * O texto é montado juntando todas as partes devolvidas pelo modelo:
     * o Gemini pode fracionar respostas longas, e ler só a primeira parte
     * produzia JSON truncado.
     */
    public <T> T structured(String system, String userMessage, Class<T> type) {
        BeanOutputConverter<T> converter = new BeanOutputConverter<>(type);
        String text = withTimeout(() -> {
            ChatResponse response = chatClient.prompt()
                .system(system)
                .user(userMessage + "\n\n" + converter.getFormat())
                .options(GoogleGenAiChatOptions.builder().responseMimeType("application/json"))
                .call()
                .chatResponse();
            return joinText(response);
        });
        return converter.convert(text);
    }

    private <T> T withTimeout(Supplier<T> call) {
        CompletableFuture<T> future = CompletableFuture.supplyAsync(call, executor);
        try {
            T result = future.get(timeout.toMillis(), TimeUnit.MILLISECONDS);
            if (result == null) {
                throw new AiUnavailableException("O modelo devolveu uma resposta vazia.", null);
            }
            return result;
        } catch (TimeoutException e) {
            future.cancel(true);
            log.warn("Chamada à LLM excedeu {} s", timeout.toSeconds());
            throw new AiUnavailableException("Tempo limite excedido na chamada ao modelo.", e);
        } catch (ExecutionException e) {
            log.warn("Falha na chamada à LLM: {}", e.getCause() == null ? e.getMessage() : e.getCause().getMessage(), e.getCause() == null ? e : e.getCause());
            throw new AiUnavailableException("Falha na chamada ao modelo.", e.getCause());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AiUnavailableException("Chamada ao modelo interrompida.", e);
        }
    }

    @PreDestroy
    void shutdown() {
        executor.shutdownNow();
    }
}
