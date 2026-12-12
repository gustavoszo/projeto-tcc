package com.tcc.monolito.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

import com.tcc.monolito.enums.PaymentMethod;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record TransactionRequestDto(
    @NotNull Long categoryId,
    @NotBlank @Size(max = 120) String description,
    // Em compra parcelada, é o valor TOTAL (dividido entre as parcelas).
    @NotNull @Positive BigDecimal value,
    // Opcional: permite registrar um lançamento passado. Sem data, usa hoje.
    @PastOrPresent LocalDate date,
    // Opcional: sem meio de pagamento, é gravado como OTHER.
    PaymentMethod paymentMethod,
    // Opcional: nº de parcelas (1 = à vista). Só vale para despesas, e não combina com recorrência.
    @Min(1) @Max(48) Integer installments,
    // Opcional: repete o lançamento todo mês.
    Boolean recurring,
    // Opcional: quantas vezes repetir (incluindo a primeira). Sem valor = para sempre.
    @Min(2) @Max(600) Integer recurrenceCount
) {
    public TransactionRequestDto(Long categoryId, String description, BigDecimal value) {
        this(categoryId, description, value, null);
    }

    public TransactionRequestDto(Long categoryId, String description, BigDecimal value, LocalDate date) {
        this(categoryId, description, value, date, null, null, null, null);
    }
}
