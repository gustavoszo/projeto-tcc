package com.tcc.monolito.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tcc.monolito.entity.RecurringTransaction;

import jakarta.persistence.LockModeType;

public interface RecurringTransactionRepository extends JpaRepository<RecurringTransaction, Long> {

    // Trava as linhas: duas requisições simultâneas não geram a mesma ocorrência duas vezes.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<RecurringTransaction> findByUserIdAndActiveTrue(Long userId);

    @Modifying
    @Query("delete from RecurringTransaction r where r.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);
}
