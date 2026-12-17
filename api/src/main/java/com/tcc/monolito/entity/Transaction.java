package com.tcc.monolito.entity;

import com.tcc.monolito.enums.PaymentMethod;
import com.tcc.monolito.enums.TransactionType;
import com.tcc.monolito.config.CryptoConverter;
import jakarta.persistence.Convert;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.EqualsAndHashCode;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "transactions", uniqueConstraints = @UniqueConstraint(
    name = "uk_transactions_recurring_date", columnNames = {"recurring_id", "date"}))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@EqualsAndHashCode(of = "id")
public class Transaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // A transação pertence diretamente ao usuário.
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    // Texto livre pode conter dados pessoais: gravado cifrado (AES-GCM).
    @Convert(converter = CryptoConverter.class)
    @Column(nullable = false)
    private String description;

    @Column(nullable = false, precision = 15, scale = 2)
    private BigDecimal value;

    // Derivado de category.getType() no service — nunca deve vir livre do client.
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TransactionType type;

    @Column(nullable = false)
    private LocalDate date;

    // Colunas anuláveis: linhas antigas (sem meio de pagamento) continuam válidas.
    @Enumerated(EnumType.STRING)
    @Column(name = "payment_method")
    private PaymentMethod paymentMethod;

    // Compra parcelada: cada parcela é uma transação própria, ligada pelo grupo.
    @Column(name = "installment_group", length = 36)
    private String installmentGroup;

    @Column(name = "installment_number")
    private Integer installmentNumber;

    @Column(name = "installment_total")
    private Integer installmentTotal;

    // Preenchido quando a transação foi gerada por um pagamento recorrente.
    // Com a data, forma uma chave única: a mesma ocorrência nunca é gerada duas vezes.
    @Column(name = "recurring_id")
    private Long recurringId;
}
