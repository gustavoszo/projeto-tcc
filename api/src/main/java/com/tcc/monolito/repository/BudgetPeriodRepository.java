package com.tcc.monolito.repository;

import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tcc.monolito.entity.BudgetPeriod;

public interface BudgetPeriodRepository extends JpaRepository<BudgetPeriod, Long> {

    boolean existsByUserIdAndMonthAndYear(Long userId, Integer month, Integer year);

    /** Meses já abertos depois do informado (para propagar criação/edição/remoção). */
    @Query("select p from BudgetPeriod p where p.user.id = :userId "
        + "and (p.year > :year or (p.year = :year and p.month > :month))")
    List<BudgetPeriod> findAfter(@Param("userId") Long userId, @Param("month") Integer month, @Param("year") Integer year);

    /** Mês aberto mais recente anterior ao informado (Pageable.ofSize(1)). */
    @Query("select p from BudgetPeriod p where p.user.id = :userId "
        + "and (p.year < :year or (p.year = :year and p.month < :month)) order by p.year desc, p.month desc")
    List<BudgetPeriod> findLatestBefore(@Param("userId") Long userId, @Param("month") Integer month,
                                        @Param("year") Integer year, Pageable page);

    @Modifying
    @Query("delete from BudgetPeriod p where p.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);
}
