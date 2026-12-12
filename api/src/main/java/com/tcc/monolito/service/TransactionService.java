package com.tcc.monolito.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.tcc.monolito.dto.TransactionRequestDto;
import com.tcc.monolito.dto.TransactionResponseDto;
import com.tcc.monolito.entity.Category;
import com.tcc.monolito.entity.RecurringTransaction;
import com.tcc.monolito.entity.Transaction;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.enums.PaymentMethod;
import com.tcc.monolito.enums.TransactionType;
import com.tcc.monolito.repository.TransactionRepository;

import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;

@RequiredArgsConstructor
@Service
public class TransactionService {

    private final TransactionRepository transactionRepository;
    private final CategoryService categoryService;
    private final RecurringTransactionService recurringService;

    // A montagem da entidade fica no service, junto com a validação de posse
    // da categoria e a derivação do type a partir dela — o client não
    // escolhe o type livremente.
    //
    // Casos especiais:
    //  - parcelado (installments > 1): cria uma transação por parcela, uma por mês;
    //  - recorrente: cria o modelo de recorrência e já gera as ocorrências vencidas.
    // Em ambos, devolve a primeira transação gerada.
    @Transactional
    public Transaction save(TransactionRequestDto dto, User currentUser) {
        Category category = findOwnedOrDefaultCategory(dto.categoryId(), currentUser);
        TransactionType type = TransactionType.valueOf(category.getType().name()); // derivado, não vem do cliente
        LocalDate date = dto.date() != null ? dto.date() : LocalDate.now();
        PaymentMethod method = dto.paymentMethod() != null ? dto.paymentMethod() : PaymentMethod.OTHER;
        int installments = dto.installments() != null ? dto.installments() : 1;
        boolean recurring = Boolean.TRUE.equals(dto.recurring());

        if (installments > 1 && type != TransactionType.EXPENSE) {
            throw new IllegalArgumentException("Apenas despesas podem ser parceladas.");
        }
        if (installments > 1 && recurring) {
            throw new IllegalArgumentException("Um lançamento não pode ser parcelado e recorrente ao mesmo tempo.");
        }

        if (recurring) {
            return saveRecurring(dto, currentUser, category, type, date, method);
        }
        if (installments > 1) {
            return saveInstallments(dto, currentUser, category, type, date, method, installments);
        }

        return transactionRepository.save(Transaction.builder()
            .user(currentUser)
            .category(category)
            .description(dto.description())
            .value(dto.value())
            .type(type)
            .date(date)
            .paymentMethod(method)
            .build());
    }

    private Transaction saveInstallments(TransactionRequestDto dto, User user, Category category,
                                         TransactionType type, LocalDate firstDate, PaymentMethod method,
                                         int installments) {
        String group = UUID.randomUUID().toString();
        BigDecimal base = dto.value().divide(BigDecimal.valueOf(installments), 2, RoundingMode.DOWN);
        // A diferença de centavos fica na primeira parcela, para a soma bater com o total.
        BigDecimal first = dto.value().subtract(base.multiply(BigDecimal.valueOf(installments - 1L)));

        Transaction firstSaved = null;
        for (int i = 0; i < installments; i++) {
            Transaction saved = transactionRepository.save(Transaction.builder()
                .user(user)
                .category(category)
                .description(dto.description())
                .value(i == 0 ? first : base)
                .type(type)
                .date(firstDate.plusMonths(i))
                .paymentMethod(method)
                .installmentGroup(group)
                .installmentNumber(i + 1)
                .installmentTotal(installments)
                .build());
            if (i == 0) firstSaved = saved;
        }
        return firstSaved;
    }

    private Transaction saveRecurring(TransactionRequestDto dto, User user, Category category,
                                      TransactionType type, LocalDate startDate, PaymentMethod method) {
        RecurringTransaction template = recurringService.create(RecurringTransaction.builder()
            .user(user)
            .category(category)
            .description(dto.description())
            .value(dto.value())
            .type(type)
            .paymentMethod(method)
            .startDate(startDate)
            .totalOccurrences(dto.recurrenceCount())
            .generatedOccurrences(0)
            .active(true)
            .build());

        // A data inicial nunca é futura (@PastOrPresent), então a 1ª ocorrência já nasce aqui.
        return recurringService.materializeDue(user.getId()).stream()
            .filter(t -> template.getId().equals(t.getRecurringId()))
            .findFirst()
            .orElseThrow();
    }

    @Transactional
    public Transaction update(Long id, TransactionRequestDto dto, User currentUser) {
        Transaction transaction = findOwned(id, currentUser);
        Category category = findOwnedOrDefaultCategory(dto.categoryId(), currentUser);

        transaction.setCategory(category);
        transaction.setDescription(dto.description());
        transaction.setValue(dto.value());
        transaction.setType(TransactionType.valueOf(category.getType().name()));
        if (dto.date() != null) {
            transaction.setDate(dto.date());
        }
        if (dto.paymentMethod() != null) {
            transaction.setPaymentMethod(dto.paymentMethod());
        }
        return transactionRepository.save(transaction);
    }

    public List<TransactionResponseDto> findByUser(User currentUser) {
        return transactionRepository.findByUserIdOrderByDateDescIdDesc(currentUser.getId()).stream()
            .map(this::toResponseDto)
            .toList();
    }

    public List<Transaction> findByUserBetween(Long userId, LocalDate start, LocalDate end) {
        return transactionRepository.findByUserIdAndDateBetweenOrderByDateAsc(userId, start, end);
    }

    public void delete(Long id, User currentUser) {
        transactionRepository.delete(findOwned(id, currentUser));
    }

    /** Exclui a transação; se for parcela e allInstallments=true, exclui todas as parcelas da compra. */
    @Transactional
    public void delete(Long id, User currentUser, boolean allInstallments) {
        Transaction transaction = findOwned(id, currentUser);
        if (allInstallments && transaction.getInstallmentGroup() != null) {
            transactionRepository.deleteAll(
                transactionRepository.findByUserIdAndInstallmentGroup(currentUser.getId(), transaction.getInstallmentGroup()));
        } else {
            transactionRepository.delete(transaction);
        }
    }

    public TransactionResponseDto toResponseDto(Transaction transaction) {
        return new TransactionResponseDto(
            transaction.getId(),
            transaction.getUser().getId(),
            transaction.getCategory().getId(),
            transaction.getDescription(),
            transaction.getValue(),
            transaction.getType(),
            transaction.getDate(),
            transaction.getPaymentMethod(),
            transaction.getInstallmentNumber(),
            transaction.getInstallmentTotal(),
            transaction.getRecurringId()
        );
    }

    private Transaction findOwned(Long id, User currentUser) {
        Transaction transaction = transactionRepository.findById(id)
            .orElseThrow(() -> new EntityNotFoundException("Transação não encontrada"));
        if (!transaction.getUser().getId().equals(currentUser.getId())) {
            throw new IllegalArgumentException("A transação não pertence ao usuário.");
        }
        return transaction;
    }

    private Category findOwnedOrDefaultCategory(Long categoryId, User currentUser) {
        Category category = categoryService.findById(categoryId);
        if (category.getUser() != null && !category.getUser().getId().equals(currentUser.getId())) {
            throw new IllegalArgumentException("A categoria não pertence ao usuário da transação.");
        }
        return category;
    }
}
