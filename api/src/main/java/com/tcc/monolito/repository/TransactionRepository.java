package com.tcc.monolito.repository;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.springframework.data.jpa.repository.Modifying;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tcc.monolito.entity.Transaction;
import com.tcc.monolito.enums.TransactionType;

public interface TransactionRepository extends JpaRepository<Transaction, Long> {

    List<Transaction> findByUserId(Long userId);

    List<Transaction> findByUserIdOrderByDateDescIdDesc(Long userId);

    boolean existsByCategoryId(Long categoryId);

    List<Transaction> findByUserIdAndDateBetweenOrderByDateAsc(Long userId, LocalDate start, LocalDate end);

    @Modifying
    @Query("delete from Transaction t where t.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);

    // Usado pelo BudgetService para calcular o "gasto atual" de uma categoria
    // no mês/ano: soma o value das transações do usuário+categoria no período.
    // Não é um campo persistido em Budget — é calculado sob demanda.
    @Query("""
        select coalesce(sum(t.value), 0)
        from Transaction t
        where t.user.id = :userId
          and t.category.id = :categoryId
          and function('MONTH', t.date) = :month
          and function('YEAR', t.date) = :year
        """)
    BigDecimal sumValueByUserAndCategoryAndPeriod(
        @Param("userId") Long userId,
        @Param("categoryId") Long categoryId,
        @Param("month") Integer month,
        @Param("year") Integer year
    );

    // Saldo disponível: só conta o que já aconteceu (parcelas e recorrências futuras ficam de fora).
    @Query("""
        select coalesce(sum(t.value), 0)
        from Transaction t
        where t.user.id = :userId
          and t.type = :type
          and t.date <= :until
        """)
    BigDecimal sumValueByUserAndTypeUntil(
        @Param("userId") Long userId,
        @Param("type") TransactionType type,
        @Param("until") LocalDate until
    );

    List<Transaction> findByUserIdAndInstallmentGroup(Long userId, String installmentGroup);

}
