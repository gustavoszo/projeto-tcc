package com.tcc.monolito.service;

import java.math.BigDecimal;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.tcc.monolito.dto.BudgetRequestDto;
import com.tcc.monolito.dto.BudgetResponseDto;
import com.tcc.monolito.dto.BudgetUpdateDto;
import com.tcc.monolito.entity.Budget;
import com.tcc.monolito.entity.Category;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.repository.BudgetRepository;
import com.tcc.monolito.repository.TransactionRepository;

import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;

// Implementação do BudgetService que ainda estava pendente: o "gasto atual"
// não é persistido em Budget — é calculado agregando Transaction por
// user+category+mês/ano (ver TransactionRepository.sumValueByUserAndCategoryAndPeriod).
@RequiredArgsConstructor
@Service
public class BudgetService {

    private final BudgetRepository budgetRepository;
    private final TransactionRepository transactionRepository;
    private final CategoryService categoryService;

    public Budget save(BudgetRequestDto dto, User currentUser) {
        Category category = categoryService.findById(dto.categoryId());

        if (category.getUser() != null && !category.getUser().getId().equals(currentUser.getId())) {
            throw new IllegalArgumentException("A categoria não pertence ao usuário.");
        }

        Budget budget = Budget.builder()
            .user(currentUser)
            .category(category)
            .limitValue(dto.limitValue())
            .month(dto.month())
            .year(dto.year())
            .build();

        return budgetRepository.save(budget);
    }

    public Budget findById(Long id) {
        return budgetRepository.findById(id)
            .orElseThrow(() -> new EntityNotFoundException("Orçamento não encontrado"));
    }

    @Transactional(readOnly = true)
    public List<BudgetResponseDto> findByUserAndPeriod(User user, Integer month, Integer year) {
        List<Budget> budgets = budgetRepository.findByUserIdAndMonthAndYear(user.getId(), month, year);
        return budgets.stream()
            .map(this::toResponseDto)
            .toList();
    }

    /** Altera só o limite; categoria, mês e ano continuam os mesmos. */
    public Budget update(Long id, BudgetUpdateDto dto, User currentUser) {
        Budget budget = findById(id);
        if (!budget.getUser().getId().equals(currentUser.getId())) {
            throw new IllegalArgumentException("O orçamento não pertence ao usuário.");
        }
        budget.setLimitValue(dto.limitValue());
        return budgetRepository.save(budget);
    }

    public void delete(Long id, User currentUser) {
        Budget budget = findById(id);
        if (!budget.getUser().getId().equals(currentUser.getId())) {
            throw new IllegalArgumentException("O orçamento não pertence ao usuário.");
        }
        budgetRepository.delete(budget);
    }

    private BudgetResponseDto toResponseDto(Budget budget) {
        BigDecimal spent = transactionRepository.sumValueByUserAndCategoryAndPeriod(
            budget.getUser().getId(),
            budget.getCategory().getId(),
            budget.getMonth(),
            budget.getYear()
        );

        return new BudgetResponseDto(
            budget.getId(),
            budget.getCategory().getId(),
            budget.getCategory().getName(),
            budget.getLimitValue(),
            spent,
            budget.getMonth(),
            budget.getYear()
        );
    }

}
