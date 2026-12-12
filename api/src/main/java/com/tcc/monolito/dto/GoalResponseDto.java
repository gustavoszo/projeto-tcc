package com.tcc.monolito.dto;

import java.math.BigDecimal;

import com.tcc.monolito.enums.GoalType;

public record GoalResponseDto(
    Long id,
    String name,
    GoalType type,
    BigDecimal targetValue,
    BigDecimal savedValue
) {
}
