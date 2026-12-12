package com.tcc.monolito.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import com.tcc.monolito.ai.AiClient;
import com.tcc.monolito.entity.Transaction;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.enums.TransactionType;
import com.tcc.monolito.repository.GoalRepository;
import com.tcc.monolito.repository.RecurringTransactionRepository;
import com.tcc.monolito.repository.TransactionRepository;
import com.tcc.monolito.repository.UserRepository;
import com.tcc.monolito.service.GoalService;

/** Garante que o seeder roda de ponta a ponta e deixa o saldo coerente (nunca negativo). */
@SpringBootTest(properties = {
    "app.seed-demo=true",
    "spring.datasource.url=jdbc:h2:mem:seedtest;DB_CLOSE_DELAY=-1;MODE=MySQL;NON_KEYWORDS=VALUE,MONTH,YEAR",
    "spring.datasource.username=sa",
    "spring.datasource.password=",
    "spring.jpa.hibernate.ddl-auto=create-drop",
    "jwt.key=0123456789012345678901234567890123456789012345678901234567890123",
    "app.crypto.key=MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE=",
    "spring.ai.google.genai.api-key=x"
})
@org.springframework.transaction.annotation.Transactional
class DemoDataSeederTest {

    @MockitoBean
    AiClient aiClient;

    @Autowired UserRepository users;
    @Autowired TransactionRepository transactions;
    @Autowired GoalRepository goals;
    @Autowired RecurringTransactionRepository recurring;
    @Autowired GoalService goalService;

    @Test
    void seed_criaUsuarioDemoComDadosCoerentes() {
        User demo = users.findByEmail("demo@tcc.com").orElseThrow();

        List<Transaction> all = transactions.findByUserId(demo.getId());
        assertThat(all.size()).isGreaterThan(60);
        assertThat(all).anyMatch(t -> t.getInstallmentTotal() != null && t.getDate().isAfter(LocalDate.now()));
        assertThat(all).anyMatch(t -> t.getRecurringId() != null);
        assertThat(all).allMatch(t -> t.getPaymentMethod() != null);
        assertThat(all.stream().filter(t -> t.getType() == TransactionType.INCOME)).isNotEmpty();

        assertThat(goals.findByUserIdOrderByIdAsc(demo.getId())).hasSize(3);
        assertThat(recurring.findByUserIdAndActiveTrue(demo.getId())).hasSize(2);
        assertThat(goalService.availableBalance(demo.getId()).signum()).isGreaterThanOrEqualTo(0);
        System.out.println("SALDO_DEMO=" + goalService.availableBalance(demo.getId()) + " TX=" + all.size());
    }
}
