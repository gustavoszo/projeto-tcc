package com.tcc.monolito.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Marca que o usuário já "abriu" um mês nos orçamentos. É o que diferencia um
 * mês nunca visto (que herda os orçamentos do mês anterior) de um mês cujos
 * orçamentos foram todos removidos de propósito (que fica vazio).
 */
@Entity
@Table(
    name = "budget_periods",
    uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "month", "year"})
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@EqualsAndHashCode(of = "id")
public class BudgetPeriod {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false)
    private Integer month;

    @Column(nullable = false)
    private Integer year;
}
