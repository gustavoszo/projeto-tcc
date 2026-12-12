package com.tcc.monolito.entity;

import java.math.BigDecimal;
import java.time.LocalDate;

import com.tcc.monolito.config.CryptoConverter;
import com.tcc.monolito.enums.PaymentMethod;
import com.tcc.monolito.enums.TransactionType;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Modelo de um lançamento mensal recorrente (aluguel, assinatura, salário...).
 * As transações são geradas conforme as datas vencem (ver RecurringTransactionService).
 */
@Entity
@Table(name = "recurring_transactions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@EqualsAndHashCode(of = "id")
public class RecurringTransaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    @Convert(converter = CryptoConverter.class)
    @Column(nullable = false)
    private String description;

    @Column(nullable = false, precision = 15, scale = 2)
    private BigDecimal value;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TransactionType type;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_method")
    private PaymentMethod paymentMethod;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    // Total de ocorrências; null = para sempre.
    @Column(name = "total_occurrences")
    private Integer totalOccurrences;

    @Column(name = "generated_occurrences", nullable = false)
    private int generatedOccurrences;

    @Column(nullable = false)
    private boolean active;

    /** Data da próxima ocorrência (sempre a partir da data inicial, preservando o dia quando possível). */
    public LocalDate nextDate() {
        return startDate.plusMonths(generatedOccurrences);
    }
}
