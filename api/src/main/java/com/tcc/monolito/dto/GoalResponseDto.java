package com.tcc.monolito.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

import com.tcc.monolito.enums.GoalType;

public record GoalResponseDto(
    Long id,
    String name,
    GoalType type,
    BigDecimal targetValue,
    BigDecimal savedValue,
    LocalDate deadline,
    String icon,
    String color
) {
}
