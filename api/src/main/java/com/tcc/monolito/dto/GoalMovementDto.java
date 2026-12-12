package com.tcc.monolito.dto;

import java.math.BigDecimal;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

/** Valor a guardar na meta (aporte) ou a resgatar dela. */
public record GoalMovementDto(@NotNull @Positive BigDecimal amount) {
}
