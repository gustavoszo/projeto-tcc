package com.tcc.monolito.enums;

/** Meio de pagamento/recebimento de um lançamento. */
public enum PaymentMethod {
    CASH,         // dinheiro
    PIX,
    DEBIT_CARD,   // cartão de débito
    CREDIT_CARD,  // cartão de crédito
    BOLETO,
    TRANSFER,     // transferência
    OTHER
}
