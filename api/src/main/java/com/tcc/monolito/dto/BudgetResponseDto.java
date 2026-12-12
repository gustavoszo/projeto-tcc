package com.tcc.monolito.dto;

import java.math.BigDecimal;

public record BudgetResponseDto(
    Long id,
    Long categoryId,
    String categoryName,
    BigDecimal limitValue,
    BigDecimal currentSpent,
    Integer month,
    Integer year
) {
}
