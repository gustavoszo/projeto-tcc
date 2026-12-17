package com.tcc.monolito.service;

import java.time.Instant;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.tcc.monolito.dto.CategoryResponseDto;
import com.tcc.monolito.dto.UserDataExportDto;
import com.tcc.monolito.dto.UserProfileDto;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.repository.BudgetRepository;
import com.tcc.monolito.repository.CategoryRepository;
import com.tcc.monolito.repository.ChatConversationRepository;
import com.tcc.monolito.repository.ChatMessageRepository;
import com.tcc.monolito.repository.GoalRepository;
import com.tcc.monolito.repository.RecurringTransactionRepository;
import com.tcc.monolito.repository.TransactionRepository;
import com.tcc.monolito.repository.UserRepository;

import lombok.RequiredArgsConstructor;

/**
 * Direitos do titular dos dados (LGPD, art. 18): consulta e correção do
 * perfil, exportação dos dados e exclusão da conta com todos os registros.
 */
@Service
@RequiredArgsConstructor
public class AccountService {

    private final UserRepository userRepository;
    private final TransactionRepository transactionRepository;
    private final GoalRepository goalRepository;
    private final RecurringTransactionRepository recurringRepository;
    private final BudgetRepository budgetRepository;
    private final com.tcc.monolito.repository.BudgetPeriodRepository budgetPeriodRepository;
    private final CategoryRepository categoryRepository;
    private final ChatConversationRepository conversationRepository;
    private final ChatMessageRepository messageRepository;
    private final TransactionService transactionService;
    private final CategoryService categoryService;
    private final ChatService chatService;

    public UserProfileDto profile(User user) {
        return new UserProfileDto(user.getId(), user.getName(), user.getEmail());
    }

    @Transactional
    public UserProfileDto updateName(User user, String name) {
        User managed = userRepository.findById(user.getId()).orElseThrow();
        managed.setName(name.trim());
        userRepository.save(managed);
        return profile(managed);
    }

    @Transactional(readOnly = true)
    public UserDataExportDto export(User user) {
        return new UserDataExportDto(
            Instant.now(),
            profile(user),
            categoryService.findVisibleForUser(user).stream()
                .filter(c -> c.getUser() != null)
                .map(c -> new CategoryResponseDto(c.getId(), c.getName(), c.getType(), false))
                .toList(),
            transactionService.findByUser(user),
            chatService.listConversations(user)
        );
    }

    /** Exclusão definitiva, na ordem que respeita as chaves estrangeiras. */
    @Transactional
    public void deleteAccount(User user) {
        Long id = user.getId();
        messageRepository.deleteAllByUserId(id);
        conversationRepository.deleteAllByUserId(id);
        recurringRepository.deleteAllByUserId(id);
        goalRepository.deleteAllByUserId(id);
        transactionRepository.deleteAllByUserId(id);
        budgetRepository.deleteAllByUserId(id);
        budgetPeriodRepository.deleteAllByUserId(id);
        budgetRepository.deleteAllByCategoryOwner(id);
        categoryRepository.deleteAllByUserId(id);
        userRepository.deleteById(id);
    }
}
