package com.tcc.monolito.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.EqualsAndHashCode;

import java.math.BigDecimal;

@Entity
@Table(
    name = "budgets",
    uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "category_id", "month", "year"})
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@EqualsAndHashCode(of = "id")
public class Budget {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    @Column(name = "limit_value", nullable = false, precision = 15, scale = 2)
    private BigDecimal limitValue;

    @Column(nullable = false)
    private Integer month;

    @Column(nullable = false)
    private Integer year;

    // AINDA NÃO IMPLEMENTADO nesta conversa: BudgetService/BudgetController.
    // Combinamos que o "gasto atual" não é campo persistido — é calculado
    // agregando Transaction por user+category+mês/ano (ver SUM na consulta).
}
