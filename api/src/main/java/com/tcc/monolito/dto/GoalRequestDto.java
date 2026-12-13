package com.tcc.monolito.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

import com.tcc.monolito.enums.GoalType;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record GoalRequestDto(
    @NotBlank @Size(max = 80) String name,
    @NotNull GoalType type,
    // Opcional para investimentos.
    @Positive BigDecimal targetValue,
    // Opcionais.
    LocalDate deadline,
    @Size(max = 30) String icon,
    @Pattern(regexp = "^#[0-9a-fA-F]{6}$", message = "Cor inválida") String color
) {
}
