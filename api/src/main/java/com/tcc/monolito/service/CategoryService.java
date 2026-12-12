package com.tcc.monolito.service;

import java.util.List;

import org.springframework.stereotype.Service;

import com.tcc.monolito.entity.Category;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.repository.CategoryRepository;
import com.tcc.monolito.repository.TransactionRepository;

import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class CategoryService {

    private final CategoryRepository categoryRepository;
    private final TransactionRepository transactionRepository;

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

    public void delete(Long id, User currentUser) {
        Category category = findById(id);
        if (category.getUser() != null && !category.getUser().getId().equals(currentUser.getId())) {
            throw new IllegalArgumentException("A categoria não pertence ao usuário.");
        }
        if (category.getUser() == null) {
            throw new IllegalArgumentException("Categorias padrão do sistema não podem ser removidas.");
        }
        // Antes, remover uma categoria com lançamentos estourava erro de chave
        // estrangeira (HTTP 500). Agora a regra é explícita.
        if (transactionRepository.existsByCategoryId(id)) {
            throw new IllegalArgumentException("A categoria possui lançamentos e não pode ser removida.");
        }
        categoryRepository.delete(category);
    }

}
