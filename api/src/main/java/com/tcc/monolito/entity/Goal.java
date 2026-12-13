package com.tcc.monolito.entity;

import java.math.BigDecimal;
import java.time.LocalDate;

import com.tcc.monolito.enums.GoalType;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Meta (cofrinho) ou investimento. O valor guardado sai do saldo disponível
 * e volta quando o usuário resgata ou exclui o item.
 */
@Entity
@Table(name = "goals")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@EqualsAndHashCode(of = "id")
public class Goal {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false, length = 80)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private GoalType type;

    // Opcional (investimentos podem não ter valor alvo).
    @Column(name = "target_value", precision = 15, scale = 2)
    private BigDecimal targetValue;

    @Column(name = "saved_value", nullable = false, precision = 15, scale = 2)
    private BigDecimal savedValue;

    // Prazo opcional para atingir a meta.
    @Column(name = "deadline")
    private LocalDate deadline;

    // Ícone (nome Material) e cor (#RRGGBB) escolhidos pelo usuário.
    @Column(length = 30)
    private String icon;

    @Column(length = 9)
    private String color;
}
