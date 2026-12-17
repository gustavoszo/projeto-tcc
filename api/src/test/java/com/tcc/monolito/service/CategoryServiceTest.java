package com.tcc.monolito.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.tcc.monolito.entity.Category;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.enums.CategoryType;
import com.tcc.monolito.repository.CategoryRepository;
import com.tcc.monolito.repository.TransactionRepository;

import jakarta.persistence.EntityNotFoundException;

@ExtendWith(MockitoExtension.class)
class CategoryServiceTest {

    @Mock
    private CategoryRepository categoryRepository;

    @Mock
    private TransactionRepository transactionRepository;

    @Mock
    private com.tcc.monolito.repository.BudgetRepository budgetRepository;

    @InjectMocks
    private CategoryService categoryService;

    private final User currentUser = User.builder().id(1L).build();

    @Test
    void findById_deveRetornarACategoria_quandoExiste() {
        Category category = Category.builder().id(10L).name("Lazer").type(CategoryType.EXPENSE).build();
        when(categoryRepository.findById(10L)).thenReturn(Optional.of(category));

        assertThat(categoryService.findById(10L)).isEqualTo(category);
    }

    @Test
    void findById_deveLancarExcecao_quandoNaoExiste() {
        when(categoryRepository.findById(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> categoryService.findById(99L))
            .isInstanceOf(EntityNotFoundException.class);
    }

    @Test
    void findVisibleForUser_deveDelegarParaORepositorio() {
        Category own = Category.builder().id(1L).user(currentUser).build();
        when(categoryRepository.findByUserIdOrUserIsNull(currentUser.getId())).thenReturn(List.of(own));

        List<Category> result = categoryService.findVisibleForUser(currentUser);

        assertThat(result).containsExactly(own);
    }

    @Test
    void save_deveDelegarParaORepositorio() {
        Category category = Category.builder().user(currentUser).name("Transporte").type(CategoryType.EXPENSE).build();
        when(categoryRepository.save(category)).thenReturn(category);

        assertThat(categoryService.save(category)).isEqualTo(category);
    }

    @Test
    void delete_deveRemover_quandoCategoriaEhDoUsuario() {
        Category category = Category.builder().id(1L).user(currentUser).build();
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));

        categoryService.delete(1L, currentUser);

        verify(categoryRepository).delete(category);
    }

    @Test
    void delete_deveImpedirRemoverCategoriaPadraoDoSistema() {
        // Categorias padrão são compartilhadas por todos os usuários: um
        // usuário não pode removê-las para os demais.
        Category systemCategory = Category.builder().id(2L).user(null).build();
        when(categoryRepository.findById(2L)).thenReturn(Optional.of(systemCategory));

        assertThatThrownBy(() -> categoryService.delete(2L, currentUser))
            .isInstanceOf(IllegalArgumentException.class);

        verify(categoryRepository, never()).delete(any());
    }

    @Test
    void delete_deveImpedirRemoverCategoriaComLancamentos() {
        Category category = Category.builder().id(1L).user(currentUser).build();
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));
        when(transactionRepository.existsByCategoryId(1L)).thenReturn(true);

        assertThatThrownBy(() -> categoryService.delete(1L, currentUser))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("lançamentos");

        verify(categoryRepository, never()).delete(any());
    }

    @Test
    void delete_deveLancarExcecao_quandoCategoriaEhDeOutroUsuario() {
        User outroUsuario = User.builder().id(2L).build();
        Category category = Category.builder().id(1L).user(outroUsuario).build();
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));

        assertThatThrownBy(() -> categoryService.delete(1L, currentUser))
            .isInstanceOf(jakarta.persistence.EntityNotFoundException.class);

        verify(categoryRepository, never()).delete(any());
    }
}
