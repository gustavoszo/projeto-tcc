package com.tcc.monolito.dto;

/** Sugestão de categoria; categoryId nulo quando não foi possível sugerir. */
public record CategorySuggestionDto(Long categoryId, String categoryName, String origem) {

    /** Formato pedido ao modelo. */
    public record LlmChoice(Long categoriaId) {
    }
}
