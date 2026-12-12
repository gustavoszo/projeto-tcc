package com.tcc.monolito.repository;

import java.math.BigDecimal;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tcc.monolito.entity.Goal;

public interface GoalRepository extends JpaRepository<Goal, Long> {

    List<Goal> findByUserIdOrderByIdAsc(Long userId);

    @Query("select coalesce(sum(g.savedValue), 0) from Goal g where g.user.id = :userId")
    BigDecimal sumSavedByUserId(@Param("userId") Long userId);

    @Modifying
    @Query("delete from Goal g where g.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);
}
