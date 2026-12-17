package com.tcc.monolito.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.tcc.monolito.entity.RecurringTransaction;
import com.tcc.monolito.entity.Transaction;
import com.tcc.monolito.enums.PaymentMethod;
import com.tcc.monolito.enums.TransactionType;
import com.tcc.monolito.repository.CategoryRepository;
import com.tcc.monolito.repository.RecurringTransactionRepository;
import com.tcc.monolito.repository.TransactionRepository;
import com.tcc.monolito.repository.UserRepository;

/**
 * Várias requisições abertas ao mesmo tempo (a tela dispara várias consultas
 * por vez) não podem gerar a mesma ocorrência recorrente mais de uma vez.
 */
class RecurringConcurrencyTest extends IntegrationTestBase {

    @Autowired com.tcc.monolito.service.RecurringTransactionService service;
    @Autowired RecurringTransactionRepository recurring;
    @Autowired TransactionRepository transactions;
    @Autowired UserRepository users;
    @Autowired CategoryRepository categories;

    @Test
    void chamadasSimultaneas_naoDuplicamOcorrencias() throws Exception {
        String token = registerAndLogin();
        long userId = body(mvc.perform(auth(get(API + "/users/me"), token)).andExpect(status().isOk())).get("id").asLong();
        long categoryId = createCategory(token, "Aluguel teste", "EXPENSE");

        RecurringTransaction modelo = recurring.save(RecurringTransaction.builder()
            .user(users.findById(userId).orElseThrow())
            .category(categories.findById(categoryId).orElseThrow())
            .description("Aluguel")
            .value(new BigDecimal("1200.00"))
            .type(TransactionType.EXPENSE)
            .paymentMethod(PaymentMethod.OTHER)
            .startDate(LocalDate.now().minusMonths(3))
            .generatedOccurrences(0)
            .active(true)
            .build());

        int threads = 8;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        List<Future<Integer>> futures = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            Callable<Integer> tarefa = () -> service.materializeDue(userId).size();
            futures.add(pool.submit(tarefa));
        }
        int totalCriado = 0;
        for (Future<Integer> f : futures) {
            totalCriado += f.get();
        }
        pool.shutdown();

        List<Transaction> geradas = transactions.findByUserId(userId).stream()
            .filter(t -> modelo.getId().equals(t.getRecurringId())).toList();
        // 3 meses atrás, 2, 1 e o mês atual: 4 ocorrências, cada data uma única vez.
        assertThat(geradas).hasSize(4);
        assertThat(geradas.stream().map(Transaction::getDate).distinct()).hasSize(4);
        assertThat(totalCriado).isEqualTo(4);
    }
}
