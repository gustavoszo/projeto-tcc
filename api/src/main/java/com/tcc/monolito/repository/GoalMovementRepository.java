package com.tcc.monolito.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.tcc.monolito.entity.GoalMovement;

public interface GoalMovementRepository extends JpaRepository<GoalMovement, Long> {

    List<GoalMovement> findByGoalIdOrderByCreatedAtAscIdAsc(Long goalId);
}
