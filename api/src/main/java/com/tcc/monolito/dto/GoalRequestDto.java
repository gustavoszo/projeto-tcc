package com.tcc.monolito.dto;

import java.math.BigDecimal;

import com.tcc.monolito.enums.GoalType;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record GoalRequestDto(
    @NotBlank @Size(max = 80) String name,
    @NotNull GoalType type,
    // Opcional para investimentos.
    @Positive BigDecimal targetValue
) {
}
