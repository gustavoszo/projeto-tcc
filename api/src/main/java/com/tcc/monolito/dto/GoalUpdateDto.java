package com.tcc.monolito.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/** Edição de uma meta. O tipo (meta/investimento) não muda. */
public record GoalUpdateDto(
    @NotBlank @Size(max = 80) String name,
    @Positive BigDecimal targetValue,
    LocalDate deadline,
    @Size(max = 30) String icon,
    @Pattern(regexp = "^#[0-9a-fA-F]{6}$", message = "Cor inválida") String color
) {
}
