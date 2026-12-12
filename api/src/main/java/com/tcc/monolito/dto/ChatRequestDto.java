package com.tcc.monolito.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * conversationId é opcional: sem ele, a API abre uma nova conversa.
 */
public record ChatRequestDto(
    @NotBlank @Size(max = 1000) String message,
    String conversationId
) {
    public ChatRequestDto(String message) {
        this(message, null);
    }
}
