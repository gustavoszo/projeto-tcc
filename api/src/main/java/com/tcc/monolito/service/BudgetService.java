package com.tcc.monolito.service;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.tcc.monolito.dto.BudgetRequestDto;
import com.tcc.monolito.dto.BudgetResponseDto;
import com.tcc.monolito.dto.BudgetUpdateDto;
import com.tcc.monolito.entity.Budget;
import com.tcc.monolito.entity.BudgetPeriod;
import com.tcc.monolito.entity.Category;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.enums.CategoryType;
import com.tcc.monolito.exception.ConflictException;
import com.tcc.monolito.repository.BudgetPeriodRepository;
import com.tcc.monolito.repository.BudgetRepository;
import com.tcc.monolito.repository.TransactionRepository;
import com.tcc.monolito.repository.UserRepository;

import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;

/**
 * Orçamentos mensais por categoria.
 *
 * <p>Regra de repetição: os orçamentos se repetem sozinhos. Ao abrir um mês que
 * nunca foi aberto, ele herda os orçamentos do mês aberto mais recente anterior.
 * Criar, alterar o limite ou remover um orçamento vale daquele mês em diante
 * (os meses seguintes já abertos são ajustados; os ainda não abertos herdam o
 * resultado quando forem abertos). Meses anteriores não mudam.
 *
 * <p>O "gasto atual" não é persistido: é calculado somando as transações do
 * usuário na categoria e no mês.
 */
@RequiredArgsConstructor
@Service
public class BudgetService {

    private final BudgetRepository budgetRepository;
    private final BudgetPeriodRepository periodRepository;
    private final TransactionRepository transactionRepository;
    private final UserRepository userRepository;
    private final CategoryService categoryService;

    @Transactional
    public Budget save(BudgetRequestDto dto, User currentUser) {
        Category category = categoryService.findById(dto.categoryId());

        if (category.getUser() != null && !category.getUser().getId().equals(currentUser.getId())) {
            throw new EntityNotFoundException("Categoria não encontrada");
        }
        if (category.getType() != CategoryType.EXPENSE) {
            throw new IllegalArgumentException("Orçamento só pode ser definido para categorias de despesa.");
        }
        ensurePeriod(currentUser, dto.month(), dto.year());
        if (budgetRepository.findByUserIdAndCategoryIdAndMonthAndYear(
                currentUser.getId(), category.getId(), dto.month(), dto.year()).isPresent()) {
            throw new ConflictException("Já existe um orçamento para esta categoria neste mês.");
        }

        Budget budget = budgetRepository.save(novo(currentUser, category, dto.limitValue(), dto.month(), dto.year()));

        // Meses seguintes que já foram abertos passam a ter o mesmo orçamento (sem sobrescrever o que já existe).
        for (BudgetPeriod p : periodRepository.findAfter(currentUser.getId(), dto.month(), dto.year())) {
            if (budgetRepository.findByUserIdAndCategoryIdAndMonthAndYear(
                    currentUser.getId(), category.getId(), p.getMonth(), p.getYear()).isEmpty()) {
                budgetRepository.save(novo(currentUser, category, dto.limitValue(), p.getMonth(), p.getYear()));
            }
        }
        return budget;
    }

    public Budget findById(Long id) {
        return budgetRepository.findById(id)
            .orElseThrow(() -> new EntityNotFoundException("Orçamento não encontrado"));
    }

    /** Lista os orçamentos do mês; se o mês nunca foi aberto, ele herda os do mês anterior. */
    @Transactional
    public List<BudgetResponseDto> findByUserAndPeriod(User user, Integer month, Integer year) {
        ensurePeriod(user, month, year);
        return budgetRepository.findByUserIdAndMonthAndYear(user.getId(), month, year).stream()
            .map(this::toResponseDto)
            .toList();
    }

    /** Altera o limite deste mês e de todos os seguintes; meses anteriores não mudam. */
    @Transactional
    public Budget update(Long id, BudgetUpdateDto dto, User currentUser) {
        Budget budget = findOwned(id, currentUser);
        List<Budget> afetados = budgetRepository.findFromPeriod(
            currentUser.getId(), budget.getCategory().getId(), budget.getMonth(), budget.getYear());
        afetados.forEach(b -> b.setLimitValue(dto.limitValue()));
        budgetRepository.saveAll(afetados);
        return budget;
    }

    /** Remove o orçamento deste mês e dos seguintes; meses anteriores não mudam. */
    @Transactional
    public void delete(Long id, User currentUser) {
        Budget budget = findOwned(id, currentUser);
        budgetRepository.deleteAll(budgetRepository.findFromPeriod(
            currentUser.getId(), budget.getCategory().getId(), budget.getMonth(), budget.getYear()));
    }

    /**
     * Garante que o mês esteja "aberto". Na primeira abertura, copia os orçamentos
     * do mês anterior mais recente que o usuário já tenha tido (aberto ou, para
     * dados antigos, apenas com orçamentos cadastrados). A linha do usuário é
     * travada para que duas requisições simultâneas não copiem duas vezes.
     */
    void ensurePeriod(User user, Integer month, Integer year) {
        if (periodRepository.existsByUserIdAndMonthAndYear(user.getId(), month, year)) {
            return;
        }
        userRepository.lockById(user.getId());
        if (periodRepository.existsByUserIdAndMonthAndYear(user.getId(), month, year)) {
            return;
        }

        var ultimoAberto = periodRepository.findLatestBefore(user.getId(), month, year, PageRequest.ofSize(1));
        var ultimoComOrcamento = budgetRepository.findLatestBefore(user.getId(), month, year, PageRequest.ofSize(1));

        Integer origemMes = null;
        Integer origemAno = null;
        if (!ultimoAberto.isEmpty()) {
            origemMes = ultimoAberto.get(0).getMonth();
            origemAno = ultimoAberto.get(0).getYear();
        }
        if (!ultimoComOrcamento.isEmpty()) {
            Budget b = ultimoComOrcamento.get(0);
            if (origemMes == null || b.getYear() * 12 + b.getMonth() > origemAno * 12 + origemMes) {
                origemMes = b.getMonth();
                origemAno = b.getYear();
            }
        }

        if (origemMes != null) {
            List<Budget> copias = new ArrayList<>();
            for (Budget b : budgetRepository.findByUserIdAndMonthAndYear(user.getId(), origemMes, origemAno)) {
                copias.add(novo(user, b.getCategory(), b.getLimitValue(), month, year));
            }
            budgetRepository.saveAll(copias);
        }
        periodRepository.save(BudgetPeriod.builder().user(user).month(month).year(year).build());
    }

    private Budget findOwned(Long id, User currentUser) {
        Budget budget = findById(id);
        if (!budget.getUser().getId().equals(currentUser.getId())) {
            throw new EntityNotFoundException("Orçamento não encontrado");
        }
        return budget;
    }

    private static Budget novo(User user, Category category, BigDecimal limit, Integer month, Integer year) {
        return Budget.builder().user(user).category(category).limitValue(limit).month(month).year(year).build();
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
