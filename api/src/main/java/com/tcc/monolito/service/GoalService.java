package com.tcc.monolito.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.tcc.monolito.dto.GoalRequestDto;
import com.tcc.monolito.dto.GoalResponseDto;
import com.tcc.monolito.entity.Goal;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.enums.TransactionType;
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

    @Transactional
    public GoalResponseDto create(GoalRequestDto dto, User user) {
        Goal goal = goalRepository.save(Goal.builder()
            .user(user)
            .name(dto.name().trim())
            .type(dto.type())
            .targetValue(dto.targetValue())
            .savedValue(BigDecimal.ZERO)
            .build());
        return toDto(goal);
    }

    @Transactional(readOnly = true)
    public List<GoalResponseDto> findByUser(User user) {
        return goalRepository.findByUserIdOrderByIdAsc(user.getId()).stream().map(this::toDto).toList();
    }

    /** Guarda dinheiro na meta/investimento, retirando do saldo disponível. */
    @Transactional
    public GoalResponseDto deposit(Long id, BigDecimal amount, User user) {
        Goal goal = findOwned(id, user);
        if (amount.compareTo(availableBalance(user.getId())) > 0) {
            throw new IllegalArgumentException("Saldo insuficiente para guardar este valor.");
        }
        goal.setSavedValue(goal.getSavedValue().add(amount));
        return toDto(goalRepository.save(goal));
    }

    /** Resgata dinheiro da meta/investimento de volta para o saldo disponível. */
    @Transactional
    public GoalResponseDto withdraw(Long id, BigDecimal amount, User user) {
        Goal goal = findOwned(id, user);
        if (amount.compareTo(goal.getSavedValue()) > 0) {
            throw new IllegalArgumentException("O valor excede o que está guardado.");
        }
        goal.setSavedValue(goal.getSavedValue().subtract(amount));
        return toDto(goalRepository.save(goal));
    }

    /** Exclui o item; o valor guardado volta ao saldo (deixa de ser abatido). */
    @Transactional
    public void delete(Long id, User user) {
        goalRepository.delete(findOwned(id, user));
    }

    public BigDecimal availableBalance(Long userId) {
        LocalDate today = LocalDate.now();
        BigDecimal income = transactionRepository.sumValueByUserAndTypeUntil(userId, TransactionType.INCOME, today);
        BigDecimal expense = transactionRepository.sumValueByUserAndTypeUntil(userId, TransactionType.EXPENSE, today);
        return income.subtract(expense).subtract(goalRepository.sumSavedByUserId(userId));
    }

    private Goal findOwned(Long id, User user) {
        Goal goal = goalRepository.findById(id)
            .orElseThrow(() -> new EntityNotFoundException("Meta não encontrada"));
        if (!goal.getUser().getId().equals(user.getId())) {
            throw new IllegalArgumentException("A meta não pertence ao usuário.");
        }
        return goal;
    }

    private GoalResponseDto toDto(Goal g) {
        return new GoalResponseDto(g.getId(), g.getName(), g.getType(), g.getTargetValue(), g.getSavedValue());
    }
}
