package com.tcc.monolito.service;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.tcc.monolito.dto.RecurringTransactionResponseDto;
import com.tcc.monolito.entity.RecurringTransaction;
import com.tcc.monolito.entity.Transaction;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.enums.PaymentMethod;
import com.tcc.monolito.repository.RecurringTransactionRepository;
import com.tcc.monolito.repository.TransactionRepository;

import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;

/**
 * Pagamentos recorrentes (ex.: aluguel). Em vez de um agendador, as ocorrências
 * vencidas são geradas sob demanda sempre que o usuário consulta seus lançamentos.
 */
@Service
@RequiredArgsConstructor
public class RecurringTransactionService {

    // Trava de segurança contra laços longos (ex.: recorrência antiga e infinita).
    private static final int MAX_CATCH_UP = 600;

    private final RecurringTransactionRepository recurringRepository;
    private final TransactionRepository transactionRepository;

    @Transactional
    public RecurringTransaction create(RecurringTransaction template) {
        return recurringRepository.save(template);
    }

    /** Gera as transações cujas datas já venceram; devolve as criadas. */
    @Transactional
    public List<Transaction> materializeDue(Long userId) {
        LocalDate today = LocalDate.now();
        List<Transaction> created = new ArrayList<>();

        for (RecurringTransaction r : recurringRepository.findByUserIdAndActiveTrue(userId)) {
            int guard = 0;
            while (r.isActive() && !r.nextDate().isAfter(today) && guard++ < MAX_CATCH_UP) {
                created.add(transactionRepository.save(Transaction.builder()
                    .user(r.getUser())
                    .category(r.getCategory())
                    .description(r.getDescription())
                    .value(r.getValue())
                    .type(r.getType())
                    .date(r.nextDate())
                    .paymentMethod(r.getPaymentMethod() != null ? r.getPaymentMethod() : PaymentMethod.OTHER)
                    .recurringId(r.getId())
                    .build()));
                r.setGeneratedOccurrences(r.getGeneratedOccurrences() + 1);
                if (r.getTotalOccurrences() != null && r.getGeneratedOccurrences() >= r.getTotalOccurrences()) {
                    r.setActive(false);
                }
            }
            recurringRepository.save(r);
        }
        return created;
    }

    @Transactional
    public List<RecurringTransactionResponseDto> findActive(User user) {
        materializeDue(user.getId());
        return recurringRepository.findByUserIdAndActiveTrue(user.getId()).stream()
            .map(this::toDto)
            .toList();
    }

    /** Cancela a recorrência: o que já foi lançado permanece, nada novo é gerado. */
    @Transactional
    public void cancel(Long id, User currentUser) {
        RecurringTransaction r = recurringRepository.findById(id)
            .orElseThrow(() -> new EntityNotFoundException("Recorrência não encontrada"));
        if (!r.getUser().getId().equals(currentUser.getId())) {
            throw new IllegalArgumentException("A recorrência não pertence ao usuário.");
        }
        r.setActive(false);
        recurringRepository.save(r);
    }

    private RecurringTransactionResponseDto toDto(RecurringTransaction r) {
        return new RecurringTransactionResponseDto(
            r.getId(), r.getCategory().getId(), r.getDescription(), r.getValue(), r.getType(),
            r.getPaymentMethod(), r.getStartDate(), r.nextDate(), r.getTotalOccurrences(),
            r.getGeneratedOccurrences());
    }
}
