package com.tcc.monolito.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.tcc.monolito.dto.GoalHistoryDto;
import com.tcc.monolito.dto.GoalRequestDto;
import com.tcc.monolito.dto.GoalResponseDto;
import com.tcc.monolito.dto.GoalUpdateDto;
import com.tcc.monolito.entity.Goal;
import com.tcc.monolito.entity.GoalMovement;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.enums.GoalMovementType;
import com.tcc.monolito.enums.TransactionType;
import com.tcc.monolito.repository.GoalMovementRepository;
import com.tcc.monolito.repository.GoalRepository;
import com.tcc.monolito.repository.TransactionRepository;

import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;

/**
 * Metas e investimentos. O valor guardado em cada um sai do saldo disponível:
 * saldo disponível = receitas - despesas (até hoje) - total guardado.
 */
@Service
@RequiredArgsConstructor
public class GoalService {

    private final GoalRepository goalRepository;
    private final TransactionRepository transactionRepository;
    private final GoalMovementRepository movementRepository;

    @Transactional
    public GoalResponseDto create(GoalRequestDto dto, User user) {
        Goal goal = goalRepository.save(Goal.builder()
            .user(user)
            .name(dto.name().trim())
            .type(dto.type())
            .targetValue(dto.targetValue())
            .savedValue(BigDecimal.ZERO)
            .deadline(dto.deadline())
            .icon(blankToNull(dto.icon()))
            .color(blankToNull(dto.color()))
            .build());
        return toDto(goal);
    }

    @Transactional
    public GoalResponseDto update(Long id, GoalUpdateDto dto, User user) {
        Goal goal = findOwned(id, user);
        goal.setName(dto.name().trim());
        goal.setTargetValue(dto.targetValue());
        goal.setDeadline(dto.deadline());
        goal.setIcon(blankToNull(dto.icon()));
        goal.setColor(blankToNull(dto.color()));
        return toDto(goalRepository.save(goal));
    }

    @Transactional(readOnly = true)
    public List<GoalResponseDto> findByUser(User user) {
        return goalRepository.findByUserIdOrderByIdAsc(user.getId()).stream().map(this::toDto).toList();
    }

    /** Guarda dinheiro na meta/investimento, retirando do saldo disponível. */
    @Transactional
    public GoalResponseDto deposit(Long id, BigDecimal amount, User user) {
        return deposit(id, amount, user, LocalDateTime.now());
    }

    /** Igual ao depósito normal, com data do registro definida (usado pelo seed de demonstração). */
    @Transactional
    public GoalResponseDto deposit(Long id, BigDecimal amount, User user, LocalDateTime at) {
        Goal goal = findOwned(id, user);
        if (amount.compareTo(availableBalance(user.getId())) > 0) {
            throw new IllegalArgumentException("Saldo insuficiente para guardar este valor.");
        }
        goal.setSavedValue(goal.getSavedValue().add(amount));
        Goal saved = goalRepository.save(goal);
        record(saved, GoalMovementType.DEPOSIT, amount, at);
        return toDto(saved);
    }

    /** Resgata dinheiro da meta/investimento de volta para o saldo disponível. */
    @Transactional
    public GoalResponseDto withdraw(Long id, BigDecimal amount, User user) {
        Goal goal = findOwned(id, user);
        if (amount.compareTo(goal.getSavedValue()) > 0) {
            throw new IllegalArgumentException("O valor excede o que está guardado.");
        }
        goal.setSavedValue(goal.getSavedValue().subtract(amount));
        Goal saved = goalRepository.save(goal);
        record(saved, GoalMovementType.WITHDRAW, amount, LocalDateTime.now());
        return toDto(saved);
    }

    /** Exclui o item; o valor guardado volta ao saldo (deixa de ser abatido). */
    @Transactional
    public void delete(Long id, User user) {
        goalRepository.delete(findOwned(id, user));
    }

    /**
     * Histórico de guardados e resgates. Metas criadas antes do histórico existir
     * ganham um registro "saldo inicial" com o valor que já tinham.
     */
    @Transactional
    public List<GoalHistoryDto> history(Long id, User user) {
        Goal goal = findOwned(id, user);
        List<GoalMovement> list = movementRepository.findByGoalIdOrderByCreatedAtAscIdAsc(goal.getId());
        if (list.isEmpty() && goal.getSavedValue().signum() > 0) {
            record(goal, GoalMovementType.INITIAL, goal.getSavedValue(), LocalDateTime.now());
            list = movementRepository.findByGoalIdOrderByCreatedAtAscIdAsc(goal.getId());
        }
        return list.stream()
            .map(m -> new GoalHistoryDto(m.getId(), m.getType(), m.getAmount(), m.getCreatedAt()))
            .toList();
    }

    public BigDecimal availableBalance(Long userId) {
        LocalDate today = LocalDate.now();
        BigDecimal income = transactionRepository.sumValueByUserAndTypeUntil(userId, TransactionType.INCOME, today);
        BigDecimal expense = transactionRepository.sumValueByUserAndTypeUntil(userId, TransactionType.EXPENSE, today);
        return income.subtract(expense).subtract(totalSaved(userId));
    }

    /** Total guardado em metas e investimentos do usuário. */
    public BigDecimal totalSaved(Long userId) {
        return goalRepository.sumSavedByUserId(userId);
    }

    private void record(Goal goal, GoalMovementType type, BigDecimal amount, LocalDateTime at) {
        movementRepository.save(GoalMovement.builder().goal(goal).type(type).amount(amount).createdAt(at).build());
    }

    private Goal findOwned(Long id, User user) {
        Goal goal = goalRepository.findById(id)
            .orElseThrow(() -> new EntityNotFoundException("Meta não encontrada"));
        if (!goal.getUser().getId().equals(user.getId())) {
            throw new EntityNotFoundException("Meta não encontrada");
        }
        return goal;
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private GoalResponseDto toDto(Goal g) {
        return new GoalResponseDto(g.getId(), g.getName(), g.getType(), g.getTargetValue(), g.getSavedValue(),
            g.getDeadline(), g.getIcon(), g.getColor());
    }
}
