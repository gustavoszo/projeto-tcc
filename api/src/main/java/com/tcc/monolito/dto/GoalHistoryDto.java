package com.tcc.monolito.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.tcc.monolito.enums.GoalMovementType;

/** Uma linha do histórico de uma meta. */
public record GoalHistoryDto(
    Long id,
    GoalMovementType type,
    BigDecimal amount,
    LocalDateTime createdAt
) {
}
