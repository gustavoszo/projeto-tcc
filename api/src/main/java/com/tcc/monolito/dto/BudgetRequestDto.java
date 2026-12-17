package com.tcc.monolito.dto;

import java.math.BigDecimal;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record BudgetRequestDto(
    @NotNull Long categoryId,
    @NotNull @Positive BigDecimal limitValue,
    @NotNull @Min(1) @Max(12) Integer month,
    @NotNull @Min(2000) @Max(2100) Integer year
) {
}
