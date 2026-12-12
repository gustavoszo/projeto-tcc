package com.tcc.monolito.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

import com.tcc.monolito.enums.PaymentMethod;
import com.tcc.monolito.enums.TransactionType;

public record TransactionResponseDto(
    Long id,
    Long userId,
    Long categoryId,
    String description,
    BigDecimal value,
    TransactionType type,
    LocalDate date,
    PaymentMethod paymentMethod,
    Integer installmentNumber,
    Integer installmentTotal,
    Long recurringId
) {
    public TransactionResponseDto(Long id, Long userId, Long categoryId, String description,
                                  BigDecimal value, TransactionType type, LocalDate date) {
        this(id, userId, categoryId, description, value, type, date, null, null, null, null);
    }
}
