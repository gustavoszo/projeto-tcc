package com.tcc.monolito.dto;

import java.util.List;

/**
 * fallback = true quando a resposta é a mensagem de contingência (modelo
 * indisponível). actions lista o que o assistente alterou no sistema
 * (ex.: "TRANSACAO_CRIADA:42"), para o front-end recarregar os dados.
 */
public record ChatResponseDto(String conversationId, String message, boolean fallback, List<String> actions) {
}
