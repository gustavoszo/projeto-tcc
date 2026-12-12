package com.tcc.monolito.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

import com.tcc.monolito.enums.PaymentMethod;
import com.tcc.monolito.enums.TransactionType;

public record RecurringTransactionResponseDto(
    Long id,
    Long categoryId,
    String description,
    BigDecimal value,
    TransactionType type,
    PaymentMethod paymentMethod,
    LocalDate startDate,
    LocalDate nextDate,
    Integer totalOccurrences,   // null = para sempre
    int generatedOccurrences
) {
}
