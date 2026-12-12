package com.tcc.monolito.dto;

import com.tcc.monolito.enums.CategoryType;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record CategoryRequestDto(
    @NotBlank String name,
    @NotNull CategoryType type
) {
}
