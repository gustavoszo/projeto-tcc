package com.tcc.monolito.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tcc.monolito.entity.Budget;

public interface BudgetRepository extends JpaRepository<Budget, Long> {

    @Modifying
    @Query("delete from Budget b where b.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);

    @Modifying
    @Query("delete from Budget b where b.category.id = :categoryId")
    void deleteAllByCategoryId(@Param("categoryId") Long categoryId);

    @Modifying
    @Query("delete from Budget b where b.category.id in (select c.id from Category c where c.user.id = :userId)")
    void deleteAllByCategoryOwner(@Param("userId") Long userId);


    List<Budget> findByUserIdAndMonthAndYear(Long userId, Integer month, Integer year);

    Optional<Budget> findByUserIdAndCategoryIdAndMonthAndYear(Long userId, Long categoryId, Integer month, Integer year);

    /** Orçamentos mais recentes anteriores ao mês informado (ordem decrescente de período). */
    @Query("select b from Budget b where b.user.id = :userId "
        + "and (b.year < :year or (b.year = :year and b.month < :month)) order by b.year desc, b.month desc")
    List<Budget> findLatestBefore(@Param("userId") Long userId, @Param("month") Integer month,
                                  @Param("year") Integer year, Pageable page);

    /** Orçamentos de uma categoria nesse mês e nos seguintes. */
    @Query("select b from Budget b where b.user.id = :userId and b.category.id = :categoryId "
        + "and (b.year > :year or (b.year = :year and b.month >= :month))")
    List<Budget> findFromPeriod(@Param("userId") Long userId, @Param("categoryId") Long categoryId,
                                @Param("month") Integer month, @Param("year") Integer year);

}
