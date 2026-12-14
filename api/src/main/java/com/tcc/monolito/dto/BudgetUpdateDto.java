package com.tcc.monolito.dto;

import java.math.BigDecimal;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record BudgetUpdateDto(
    @NotNull @Positive BigDecimal limitValue
) {
}
