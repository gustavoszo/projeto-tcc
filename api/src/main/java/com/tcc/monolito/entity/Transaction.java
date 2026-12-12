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
@Table(name = "transactions")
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

    // Cada usuário tem uma única conta (conceito removido) — a transação
    // pertence diretamente ao User, sem indireção por Account.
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
    @Column(name = "recurring_id")
    private Long recurringId;
}
