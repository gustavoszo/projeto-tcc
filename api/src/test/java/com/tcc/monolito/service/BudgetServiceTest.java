package com.tcc.monolito.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.tcc.monolito.dto.BudgetRequestDto;
import com.tcc.monolito.dto.BudgetResponseDto;
import com.tcc.monolito.entity.Budget;
import com.tcc.monolito.entity.Category;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.repository.BudgetRepository;
import com.tcc.monolito.repository.TransactionRepository;

import jakarta.persistence.EntityNotFoundException;

@ExtendWith(MockitoExtension.class)
class BudgetServiceTest {

    @Mock
    private BudgetRepository budgetRepository;

    @Mock
    private TransactionRepository transactionRepository;

    @Mock
    private CategoryService categoryService;

    @InjectMocks
    private BudgetService budgetService;

    private final User currentUser = User.builder().id(1L).build();

    @Test
    void save_deveCriarOrcamentoParaCategoriaDoUsuario() {
        Category category = Category.builder().id(10L).user(currentUser).name("Alimentação").build();
        BudgetRequestDto dto = new BudgetRequestDto(10L, new BigDecimal("500"), 9, 2026);

        when(categoryService.findById(10L)).thenReturn(category);
        when(budgetRepository.save(any(Budget.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Budget result = budgetService.save(dto, currentUser);

        assertThat(result.getUser()).isEqualTo(currentUser);
        assertThat(result.getCategory()).isEqualTo(category);
        assertThat(result.getLimitValue()).isEqualTo(new BigDecimal("500"));
        assertThat(result.getMonth()).isEqualTo(9);
        assertThat(result.getYear()).isEqualTo(2026);
    }

    @Test
    void save_deveLancarExcecao_quandoCategoriaForDeOutroUsuario() {
        User outroUsuario = User.builder().id(2L).build();
        Category category = Category.builder().id(10L).user(outroUsuario).build();
        BudgetRequestDto dto = new BudgetRequestDto(10L, new BigDecimal("500"), 9, 2026);

        when(categoryService.findById(10L)).thenReturn(category);

        assertThatThrownBy(() -> budgetService.save(dto, currentUser))
            .isInstanceOf(IllegalArgumentException.class);

        verify(budgetRepository, never()).save(any());
    }

    @Test
    void findById_deveLancarExcecao_quandoNaoEncontrado() {
        when(budgetRepository.findById(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> budgetService.findById(99L))
            .isInstanceOf(EntityNotFoundException.class);
    }

    @Test
    void findByUserAndPeriod_deveCalcularOGastoAtualDaCategoria() {
        Category category = Category.builder().id(10L).name("Alimentação").build();
        Budget budget = Budget.builder()
            .id(1L)
            .user(currentUser)
            .category(category)
            .limitValue(new BigDecimal("500"))
            .month(9)
            .year(2026)
            .build();

        when(budgetRepository.findByUserIdAndMonthAndYear(currentUser.getId(), 9, 2026)).thenReturn(List.of(budget));
        when(transactionRepository.sumValueByUserAndCategoryAndPeriod(currentUser.getId(), 10L, 9, 2026))
            .thenReturn(new BigDecimal("150.50"));

        List<BudgetResponseDto> result = budgetService.findByUserAndPeriod(currentUser, 9, 2026);

        assertThat(result).hasSize(1);
        BudgetResponseDto dto = result.get(0);
        assertThat(dto.id()).isEqualTo(1L);
        assertThat(dto.categoryId()).isEqualTo(10L);
        assertThat(dto.limitValue()).isEqualTo(new BigDecimal("500"));
        assertThat(dto.currentSpent()).isEqualTo(new BigDecimal("150.50"));
    }

    @Test
    void delete_deveRemover_quandoOrcamentoEhDoUsuario() {
        Budget budget = Budget.builder().id(1L).user(currentUser).build();
        when(budgetRepository.findById(1L)).thenReturn(Optional.of(budget));

        budgetService.delete(1L, currentUser);

        verify(budgetRepository).delete(budget);
    }

    @Test
    void delete_deveLancarExcecao_quandoOrcamentoEhDeOutroUsuario() {
        User outroUsuario = User.builder().id(2L).build();
        Budget budget = Budget.builder().id(1L).user(outroUsuario).build();
        when(budgetRepository.findById(1L)).thenReturn(Optional.of(budget));

        assertThatThrownBy(() -> budgetService.delete(1L, currentUser))
            .isInstanceOf(IllegalArgumentException.class);

        verify(budgetRepository, never()).delete(any());
    }
}
