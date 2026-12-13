package com.tcc.monolito.config;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.tcc.monolito.dto.BudgetRequestDto;
import com.tcc.monolito.dto.GoalRequestDto;
import com.tcc.monolito.dto.GoalResponseDto;
import com.tcc.monolito.dto.TransactionRequestDto;
import com.tcc.monolito.entity.Category;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.enums.GoalType;
import com.tcc.monolito.enums.PaymentMethod;
import com.tcc.monolito.repository.CategoryRepository;
import com.tcc.monolito.repository.UserRepository;
import com.tcc.monolito.service.BudgetService;
import com.tcc.monolito.service.GoalService;
import com.tcc.monolito.service.RecurringTransactionService;
import com.tcc.monolito.service.TransactionService;
import com.tcc.monolito.service.UserService;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Popula o banco com um usuário de demonstração e ~6 meses de lançamentos
 * (receitas, despesas, parcelas, recorrências, metas e orçamentos).
 *
 * Só roda com SEED_DEMO=true (app.seed-demo) e é idempotente: se o usuário
 * demo já existe, não faz nada. Passa pelos services da aplicação, então as
 * descrições são gravadas cifradas, como em uso real.
 *
 * Login: demo@tcc.com / Demo@1234
 */
@Slf4j
@Component
@Order(2) // depois do DataInitializer (papéis e categorias padrão)
@ConditionalOnProperty(name = "app.seed-demo", havingValue = "true")
@RequiredArgsConstructor
public class DemoDataSeeder implements ApplicationRunner {

    static final String EMAIL = "demo@tcc.com";
    static final String PASSWORD = "Demo@1234";

    private final UserRepository userRepository;
    private final UserService userService;
    private final CategoryRepository categoryRepository;
    private final TransactionService transactionService;
    private final RecurringTransactionService recurringService;
    private final GoalService goalService;
    private final BudgetService budgetService;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (userRepository.findByEmail(EMAIL).isPresent()) {
            log.info("Seed demo: usuário {} já existe, nada a fazer.", EMAIL);
            return;
        }

        User user = userService.save(User.builder().name("Usuário Demo").email(EMAIL).password(PASSWORD).build());
        List<Category> categories = categoryRepository.findByUserIsNull();

        // --- Receitas e despesas dos últimos 6 meses (mais antigo primeiro) ---
        for (int m = 5; m >= 0; m--) {
            tx(user, categories, "Salário", "Salário", 5200, day(m, 5), PaymentMethod.TRANSFER);
            tx(user, categories, "Alimentação", "Supermercado", 520 + 35 * (m % 3), day(m, 8), PaymentMethod.DEBIT_CARD);
            tx(user, categories, "Alimentação", "Feira e padaria", 140 + 10 * (m % 4), day(m, 14), PaymentMethod.PIX);
            tx(user, categories, "Alimentação", "Restaurante", 90 + 25 * (m % 3), day(m, 20), PaymentMethod.CREDIT_CARD);
            tx(user, categories, "Transporte", "Combustível", 260 + 20 * (m % 2), day(m, 11), PaymentMethod.CREDIT_CARD);
            tx(user, categories, "Transporte", "Aplicativo de transporte", 60 + 15 * (m % 3), day(m, 22), PaymentMethod.PIX);
            tx(user, categories, "Contas e serviços", "Internet", 99.90, day(m, 15), PaymentMethod.BOLETO);
            tx(user, categories, "Contas e serviços", "Energia elétrica", 150 + 12 * (m % 4), day(m, 18), PaymentMethod.BOLETO);
            tx(user, categories, "Lazer", "Cinema e saídas", 110 + 30 * (m % 3), day(m, 25), PaymentMethod.CREDIT_CARD);
            if (m % 2 == 0) {
                tx(user, categories, "Saúde", "Farmácia", 85 + 10 * m, day(m, 17), PaymentMethod.PIX);
            }
        }
        tx(user, categories, "Outras receitas", "Freelance de site", 800, day(3, 12), PaymentMethod.PIX);
        tx(user, categories, "Outras receitas", "Venda de bicicleta", 450, day(1, 9), PaymentMethod.PIX);

        // --- Recorrentes (aluguel todo mês; streaming por tempo limitado) ---
        recurring(user, categories, "Moradia", "Aluguel", 1500, day(5, 10), PaymentMethod.PIX, null);
        recurring(user, categories, "Lazer", "Assinatura de streaming", 39.90, day(4, 3), PaymentMethod.CREDIT_CARD, 12);

        // --- Compras parceladas no cartão (parte já paga, parte a vencer) ---
        installments(user, categories, "Educação", "Notebook", 3600, day(3, 6), 12);
        installments(user, categories, "Moradia", "Geladeira", 2400, day(1, 13), 10);

        // --- Metas e investimentos (aportes saem do saldo) ---
        LocalDate hoje0 = LocalDate.now();
        GoalResponseDto reserva = goalService.create(new GoalRequestDto("Reserva de emergência", GoalType.GOAL, bd(10000),
            hoje0.plusMonths(14).with(java.time.temporal.TemporalAdjusters.lastDayOfMonth()), "shield", "#0071e3"), user);
        GoalResponseDto viagem = goalService.create(new GoalRequestDto("Viagem de fim de ano", GoalType.GOAL, bd(4000),
            hoje0.plusMonths(7).with(java.time.temporal.TemporalAdjusters.lastDayOfMonth()), "flight", "#c25e00"), user);
        GoalResponseDto selic = goalService.create(new GoalRequestDto("Tesouro Selic", GoalType.INVESTMENT, null,
            null, "trending_up", "#248a3d"), user);
        // Aportes ao longo dos últimos meses (o total é o mesmo de antes: 2.500 / 1.200 / 3.000).
        aporte(reserva, user, 4, 500);
        aporte(reserva, user, 3, 500);
        aporte(reserva, user, 2, 700);
        aporte(reserva, user, 0, 800);
        aporte(viagem, user, 3, 300);
        aporte(viagem, user, 1, 400);
        aporte(viagem, user, 0, 500);
        aporte(selic, user, 4, 1000);
        aporte(selic, user, 2, 1000);
        aporte(selic, user, 1, 1000);

        // --- Orçamentos do mês atual ---
        LocalDate hoje = LocalDate.now();
        budget(user, categories, "Alimentação", 1000, hoje);
        budget(user, categories, "Lazer", 350, hoje);
        budget(user, categories, "Transporte", 400, hoje);

        log.info("Seed demo concluído. Login: {} / {}", EMAIL, PASSWORD);
    }

    // ---------- auxiliares ----------

    private void aporte(GoalResponseDto goal, User user, int monthsAgo, double value) {
        goalService.deposit(goal.id(), bd(value), user, LocalDate.now().minusMonths(monthsAgo).atTime(10, 0));
    }

    private void tx(User user, List<Category> cats, String category, String description, double value,
                    LocalDate date, PaymentMethod method) {
        transactionService.save(new TransactionRequestDto(id(cats, category), description, bd(value), date,
            method, null, null, null), user);
    }

    private void recurring(User user, List<Category> cats, String category, String description, double value,
                           LocalDate start, PaymentMethod method, Integer count) {
        transactionService.save(new TransactionRequestDto(id(cats, category), description, bd(value), start,
            method, null, true, count), user);
    }

    private void installments(User user, List<Category> cats, String category, String description, double total,
                              LocalDate date, int n) {
        transactionService.save(new TransactionRequestDto(id(cats, category), description, bd(total), date,
            PaymentMethod.CREDIT_CARD, n, null, null), user);
    }

    private void budget(User user, List<Category> cats, String category, double limit, LocalDate today) {
        budgetService.save(new BudgetRequestDto(id(cats, category), bd(limit), today.getMonthValue(), today.getYear()), user);
    }

    private Long id(List<Category> cats, String name) {
        return cats.stream().filter(c -> c.getName().equals(name)).findFirst()
            .orElseThrow(() -> new IllegalStateException("Categoria padrão não encontrada: " + name)).getId();
    }

    /** Dia do mês de 'monthsAgo' meses atrás, nunca no futuro (a API rejeita datas futuras). */
    private LocalDate day(int monthsAgo, int dayOfMonth) {
        LocalDate base = LocalDate.now().minusMonths(monthsAgo);
        LocalDate d = base.withDayOfMonth(Math.min(dayOfMonth, base.lengthOfMonth()));
        return d.isAfter(LocalDate.now()) ? LocalDate.now() : d;
    }

    private static BigDecimal bd(double v) {
        return BigDecimal.valueOf(v).setScale(2, java.math.RoundingMode.HALF_UP);
    }
}
