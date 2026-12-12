package com.tcc.monolito.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;

import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;

class AiClientTest {

    private AiClient clientWith(ChatClient chatClient, long timeoutSeconds) {
        ChatClient.Builder builder = mock(ChatClient.Builder.class);
        when(builder.build()).thenReturn(chatClient);
        return new AiClient(builder, timeoutSeconds);
    }

    @Test
    void devolveARespostaDoModelo() {
        ChatClient chat = mock(ChatClient.class, RETURNS_DEEP_STUBS);
        when(chat.prompt().system(anyString()).messages(anyList()).user(anyString()).tools(any())
                .toolContext(anyMap()).call().chatResponse())
            .thenReturn(respostaEmPartes("res", "posta"));
        AiClient client = clientWith(chat, 5);
        assertThat(client.converse("s", List.of(), "u", new Object(), Map.of())).isEqualTo("resposta");
    }

    @Test
    void excedeTempoLimite_lancaAiUnavailable() {
        ChatClient chat = mock(ChatClient.class, RETURNS_DEEP_STUBS);
        when(chat.prompt().system(anyString()).messages(anyList()).user(anyString()).tools(any())
                .toolContext(anyMap()).call().chatResponse())
            .thenAnswer(inv -> {
                Thread.sleep(3000);
                return respostaEmPartes("tarde demais");
            });
        AiClient client = clientWith(chat, 1);
        long inicio = System.currentTimeMillis();
        assertThatThrownBy(() -> client.converse("s", List.of(), "u", new Object(), Map.of()))
            .isInstanceOf(AiUnavailableException.class)
            .hasMessageContaining("Tempo limite");
        assertThat(System.currentTimeMillis() - inicio).isLessThan(2500);
    }

    @Test
    void erroDoModelo_lancaAiUnavailable() {
        ChatClient chat = mock(ChatClient.class, RETURNS_DEEP_STUBS);
        when(chat.prompt().system(anyString()).messages(anyList()).user(anyString()).tools(any())
                .toolContext(anyMap()).call().chatResponse())
            .thenThrow(new RuntimeException("503 UNAVAILABLE"));
        AiClient client = clientWith(chat, 5);
        assertThatThrownBy(() -> client.converse("s", List.of(), "u", new Object(), Map.of())).isInstanceOf(AiUnavailableException.class);
    }

    @Test
    void respostaVazia_lancaAiUnavailable() {
        ChatClient chat = mock(ChatClient.class, RETURNS_DEEP_STUBS);
        when(chat.prompt().system(anyString()).messages(anyList()).user(anyString()).tools(any())
                .toolContext(anyMap()).call().chatResponse())
            .thenReturn(null);
        AiClient client = clientWith(chat, 5);
        assertThatThrownBy(() -> client.converse("s", List.of(), "u", new Object(), Map.of())).isInstanceOf(AiUnavailableException.class);
    }

    /** Simula o Gemini devolvendo a resposta fracionada em várias gerações. */
    private static ChatResponse respostaEmPartes(String... partes) {
        return new ChatResponse(java.util.Arrays.stream(partes)
            .map(p -> new Generation(new AssistantMessage(p)))
            .toList());
    }
}
