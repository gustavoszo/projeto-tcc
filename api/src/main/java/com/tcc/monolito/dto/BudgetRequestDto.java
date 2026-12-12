package com.tcc.monolito.dto;

import java.math.BigDecimal;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record BudgetRequestDto(
    @NotNull Long categoryId,
    @NotNull @Positive BigDecimal limitValue,
    @NotNull Integer month,
    @NotNull Integer year
) {
}
