package com.tcc.monolito.service;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.tcc.monolito.entity.Category;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.repository.BudgetRepository;
import com.tcc.monolito.repository.CategoryRepository;
import com.tcc.monolito.repository.TransactionRepository;

import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class CategoryService {

    private final CategoryRepository categoryRepository;
    private final TransactionRepository transactionRepository;
    private final BudgetRepository budgetRepository;

    public Category findById(Long id) {
        return categoryRepository.findById(id)
            .orElseThrow(() -> new EntityNotFoundException("Categoria não encontrada"));
    }

    // Categorias visíveis: as do usuário + as padrão do sistema (user = null)
    public List<Category> findVisibleForUser(User user) {
        return categoryRepository.findByUserIdOrUserIsNull(user.getId());
    }

    public Category save(Category category) {
        return categoryRepository.save(category);
    }

    @Transactional
    public void delete(Long id, User currentUser) {
        Category category = findById(id);
        if (category.getUser() != null && !category.getUser().getId().equals(currentUser.getId())) {
            throw new EntityNotFoundException("Categoria não encontrada");
        }
        if (category.getUser() == null) {
            throw new IllegalArgumentException("Categorias padrão do sistema não podem ser removidas.");
        }
        // Categoria com lançamentos não pode ser removida (evita violar a chave estrangeira).
        if (transactionRepository.existsByCategoryId(id)) {
            throw new IllegalArgumentException("A categoria possui lançamentos e não pode ser removida.");
        }
        // Os orçamentos repetidos mês a mês também saem junto com a categoria.
        budgetRepository.deleteAllByCategoryId(id);
        categoryRepository.delete(category);
    }

}
