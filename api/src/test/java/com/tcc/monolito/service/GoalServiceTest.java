package com.tcc.monolito.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.tcc.monolito.dto.GoalResponseDto;
import com.tcc.monolito.dto.GoalUpdateDto;
import com.tcc.monolito.entity.GoalMovement;
import com.tcc.monolito.enums.GoalMovementType;
import org.mockito.ArgumentCaptor;
import static org.mockito.Mockito.verify;
import java.time.LocalDate;
import com.tcc.monolito.entity.Goal;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.enums.GoalType;
import com.tcc.monolito.enums.TransactionType;
import com.tcc.monolito.repository.GoalMovementRepository;
import com.tcc.monolito.repository.GoalRepository;
import com.tcc.monolito.repository.TransactionRepository;

@ExtendWith(MockitoExtension.class)
class GoalServiceTest {

    @Mock
    private GoalRepository goalRepository;

    @Mock
    private TransactionRepository transactionRepository;

    @Mock
    private GoalMovementRepository movementRepository;

    @InjectMocks
    private GoalService goalService;

    private User user;
    private Goal goal;

    @BeforeEach
    void setUp() {
        user = User.builder().id(1L).name("Ana").email("ana@teste.com").build();
        goal = Goal.builder().id(5L).user(user).name("Viagem").type(GoalType.GOAL)
            .targetValue(new BigDecimal("1000")).savedValue(new BigDecimal("100")).build();
        when(goalRepository.findById(5L)).thenReturn(Optional.of(goal));
    }

    private void saldo(String receitas, String despesas, String guardado) {
        when(transactionRepository.sumValueByUserAndTypeUntil(eq(1L), eq(TransactionType.INCOME), any()))
            .thenReturn(new BigDecimal(receitas));
        when(transactionRepository.sumValueByUserAndTypeUntil(eq(1L), eq(TransactionType.EXPENSE), any()))
            .thenReturn(new BigDecimal(despesas));
        when(goalRepository.sumSavedByUserId(1L)).thenReturn(new BigDecimal(guardado));
    }

    @Test
    void deposit_deveAumentarOGuardado_quandoHaSaldo() {
        saldo("1000", "300", "100"); // disponível = 600
        when(goalRepository.save(any(Goal.class))).thenAnswer(i -> i.getArgument(0));

        GoalResponseDto result = goalService.deposit(5L, new BigDecimal("250"), user);

        assertThat(result.savedValue()).isEqualByComparingTo("350");
    }

    @Test
    void deposit_deveRecusar_quandoExcedeOSaldoDisponivel() {
        saldo("1000", "300", "100"); // disponível = 600

        assertThatThrownBy(() -> goalService.deposit(5L, new BigDecimal("601"), user))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("Saldo insuficiente");
    }

    @Test
    void withdraw_deveRecusar_quandoExcedeOGuardado() {
        assertThatThrownBy(() -> goalService.withdraw(5L, new BigDecimal("101"), user))
            .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void withdraw_deveDiminuirOGuardado() {
        when(goalRepository.save(any(Goal.class))).thenAnswer(i -> i.getArgument(0));

        GoalResponseDto result = goalService.withdraw(5L, new BigDecimal("40"), user);

        assertThat(result.savedValue()).isEqualByComparingTo("60");
    }

    @Test
    void deposit_deveRecusar_metaDeOutroUsuario() {
        goal.setUser(User.builder().id(2L).build());

        assertThatThrownBy(() -> goalService.deposit(5L, BigDecimal.TEN, user))
            .isInstanceOf(jakarta.persistence.EntityNotFoundException.class)
            .hasMessageContaining("não encontrada");
    }

    @Test
    void deposit_deveRegistrarMovimentacao() {
        saldo("1000", "300", "100");
        when(goalRepository.save(any(Goal.class))).thenAnswer(i -> i.getArgument(0));

        goalService.deposit(5L, new BigDecimal("50"), user);

        ArgumentCaptor<GoalMovement> captor = ArgumentCaptor.forClass(GoalMovement.class);
        verify(movementRepository).save(captor.capture());
        assertThat(captor.getValue().getType()).isEqualTo(GoalMovementType.DEPOSIT);
        assertThat(captor.getValue().getAmount()).isEqualByComparingTo("50");
    }

    @Test
    void update_deveAlterarNomeAlvoPrazoIconeECor_semMudarOTipo() {
        when(goalRepository.save(any(Goal.class))).thenAnswer(i -> i.getArgument(0));
        LocalDate prazo = LocalDate.now().plusMonths(6);

        GoalResponseDto result = goalService.update(5L,
            new GoalUpdateDto(" Casa ", new BigDecimal("2000"), prazo, "home", "#248a3d"), user);

        assertThat(result.name()).isEqualTo("Casa");
        assertThat(result.targetValue()).isEqualByComparingTo("2000");
        assertThat(result.deadline()).isEqualTo(prazo);
        assertThat(result.icon()).isEqualTo("home");
        assertThat(result.color()).isEqualTo("#248a3d");
        assertThat(result.type()).isEqualTo(GoalType.GOAL);
    }
}
