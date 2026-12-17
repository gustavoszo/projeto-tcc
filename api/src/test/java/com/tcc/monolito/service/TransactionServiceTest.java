package com.tcc.monolito.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.tcc.monolito.dto.TransactionRequestDto;
import com.tcc.monolito.entity.Category;
import com.tcc.monolito.entity.Transaction;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.enums.CategoryType;
import com.tcc.monolito.enums.PaymentMethod;
import com.tcc.monolito.enums.TransactionType;
import org.mockito.ArgumentCaptor;
import static org.mockito.Mockito.times;
import com.tcc.monolito.repository.TransactionRepository;

import jakarta.persistence.EntityNotFoundException;

@ExtendWith(MockitoExtension.class)
class TransactionServiceTest {

    @Mock
    private TransactionRepository transactionRepository;

    @Mock
    private CategoryService categoryService;

    @Mock
    private RecurringTransactionService recurringService;

    @InjectMocks
    private TransactionService transactionService;

    private User currentUser;

    @BeforeEach
    void setUp() {
        currentUser = User.builder().id(1L).name("Gustavo").email("gustavo@teste.com").build();
    }

    @Test
    void save_deveDerivarOTypeDaCategoriaESalvarATransacao() {
        Category category = Category.builder().id(10L).user(currentUser).name("Alimentação").type(CategoryType.EXPENSE).build();
        TransactionRequestDto dto = new TransactionRequestDto(10L, "Supermercado", new BigDecimal("150.50"));

        when(categoryService.findById(10L)).thenReturn(category);
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Transaction result = transactionService.save(dto, currentUser);

        assertThat(result.getUser()).isEqualTo(currentUser);
        assertThat(result.getCategory()).isEqualTo(category);
        assertThat(result.getDescription()).isEqualTo("Supermercado");
        assertThat(result.getValue()).isEqualTo(new BigDecimal("150.50"));
        assertThat(result.getType().name()).isEqualTo(CategoryType.EXPENSE.name());
        assertThat(result.getDate()).isNotNull();
    }

    @Test
    void save_devePermitirCategoriaPadraoDoSistema() {
        Category systemCategory = Category.builder().id(20L).user(null).name("Salário").type(CategoryType.INCOME).build();
        TransactionRequestDto dto = new TransactionRequestDto(20L, "Pagamento", new BigDecimal("3000"));

        when(categoryService.findById(20L)).thenReturn(systemCategory);
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Transaction result = transactionService.save(dto, currentUser);

        assertThat(result.getCategory()).isEqualTo(systemCategory);
    }

    @Test
    void save_deveLancarExcecao_quandoCategoriaForDeOutroUsuario() {
        User outroUsuario = User.builder().id(2L).build();
        Category category = Category.builder().id(30L).user(outroUsuario).name("Lazer").type(CategoryType.EXPENSE).build();
        TransactionRequestDto dto = new TransactionRequestDto(30L, "Cinema", new BigDecimal("40"));

        when(categoryService.findById(30L)).thenReturn(category);

        assertThatThrownBy(() -> transactionService.save(dto, currentUser))
            .isInstanceOf(jakarta.persistence.EntityNotFoundException.class)
            .hasMessageContaining("não encontrada");
    }

    @Test
    void findByUser_deveMapearAsTransacoesDoUsuario() {
        Category category = Category.builder().id(10L).user(currentUser).name("Alimentação").type(CategoryType.EXPENSE).build();
        Transaction transaction = Transaction.builder()
            .id(1L)
            .user(currentUser)
            .category(category)
            .description("Mercado")
            .value(new BigDecimal("100"))
            .type(com.tcc.monolito.enums.TransactionType.EXPENSE)
            .date(java.time.LocalDate.now())
            .build();

        when(transactionRepository.findByUserIdOrderByDateDescIdDesc(currentUser.getId())).thenReturn(List.of(transaction));

        List<com.tcc.monolito.dto.TransactionResponseDto> result = transactionService.findByUser(currentUser);

        assertThat(result).hasSize(1);
        assertThat(result.get(0).id()).isEqualTo(1L);
        assertThat(result.get(0).categoryId()).isEqualTo(10L);
    }

    @Test
    void delete_deveRemoverATransacao_quandoPertenceAoUsuario() {
        Transaction transaction = Transaction.builder().id(1L).user(currentUser).build();
        when(transactionRepository.findById(1L)).thenReturn(Optional.of(transaction));

        transactionService.delete(1L, currentUser);

        verify(transactionRepository).delete(transaction);
    }

    @Test
    void delete_deveLancarExcecao_quandoNaoEncontrada() {
        when(transactionRepository.findById(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> transactionService.delete(99L, currentUser))
            .isInstanceOf(EntityNotFoundException.class);
    }

    @Test
    void delete_deveLancarExcecao_quandoNaoPertenceAoUsuario() {
        User outroUsuario = User.builder().id(2L).build();
        Transaction transaction = Transaction.builder().id(1L).user(outroUsuario).build();
        when(transactionRepository.findById(1L)).thenReturn(Optional.of(transaction));

        assertThatThrownBy(() -> transactionService.delete(1L, currentUser))
            .isInstanceOf(jakarta.persistence.EntityNotFoundException.class);
    }

    @Test
    void save_deveGravarOMeioDePagamento() {
        Category category = Category.builder().id(10L).user(currentUser).name("Mercado").type(CategoryType.EXPENSE).build();
        TransactionRequestDto dto = new TransactionRequestDto(10L, "Compra", new BigDecimal("50"), null,
            PaymentMethod.CREDIT_CARD, null, null, null);
        when(categoryService.findById(10L)).thenReturn(category);
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(i -> i.getArgument(0));

        Transaction result = transactionService.save(dto, currentUser);

        assertThat(result.getPaymentMethod()).isEqualTo(PaymentMethod.CREDIT_CARD);
        assertThat(result.getInstallmentTotal()).isNull();
    }

    @Test
    void save_deveCriarUmaTransacaoPorParcela_somandoOTotal() {
        Category category = Category.builder().id(10L).user(currentUser).name("Eletro").type(CategoryType.EXPENSE).build();
        LocalDate hoje = LocalDate.now();
        TransactionRequestDto dto = new TransactionRequestDto(10L, "Geladeira", new BigDecimal("100.00"), hoje,
            PaymentMethod.CREDIT_CARD, 3, null, null);
        when(categoryService.findById(10L)).thenReturn(category);
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(i -> i.getArgument(0));

        Transaction first = transactionService.save(dto, currentUser);

        ArgumentCaptor<Transaction> captor = ArgumentCaptor.forClass(Transaction.class);
        verify(transactionRepository, times(3)).save(captor.capture());
        List<Transaction> parcelas = captor.getAllValues();

        assertThat(first.getInstallmentNumber()).isEqualTo(1);
        assertThat(parcelas).extracting(Transaction::getInstallmentNumber).containsExactly(1, 2, 3);
        assertThat(parcelas).extracting(Transaction::getDate)
            .containsExactly(hoje, hoje.plusMonths(1), hoje.plusMonths(2));
        // 100,00 / 3: a sobra de centavos fica na 1ª parcela
        assertThat(parcelas).extracting(Transaction::getValue)
            .containsExactly(new BigDecimal("33.34"), new BigDecimal("33.33"), new BigDecimal("33.33"));
        assertThat(parcelas.stream().map(Transaction::getValue).reduce(BigDecimal.ZERO, BigDecimal::add))
            .isEqualByComparingTo("100.00");
        assertThat(parcelas.stream().map(Transaction::getInstallmentGroup).distinct()).hasSize(1);
    }

    @Test
    void save_deveRecusarParcelamentoDeReceita() {
        Category category = Category.builder().id(20L).user(currentUser).name("Salário").type(CategoryType.INCOME).build();
        TransactionRequestDto dto = new TransactionRequestDto(20L, "Salário", new BigDecimal("100"), null,
            null, 2, null, null);
        when(categoryService.findById(20L)).thenReturn(category);

        assertThatThrownBy(() -> transactionService.save(dto, currentUser))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("parceladas");
    }

    @Test
    void save_deveRecusarParceladoERecorrenteJuntos() {
        Category category = Category.builder().id(10L).user(currentUser).name("Aluguel").type(CategoryType.EXPENSE).build();
        TransactionRequestDto dto = new TransactionRequestDto(10L, "Aluguel", new BigDecimal("100"), null,
            null, 2, true, null);
        when(categoryService.findById(10L)).thenReturn(category);

        assertThatThrownBy(() -> transactionService.save(dto, currentUser))
            .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void save_recorrente_deveCriarOModeloEDevolverAPrimeiraOcorrencia() {
        Category category = Category.builder().id(10L).user(currentUser).name("Aluguel").type(CategoryType.EXPENSE).build();
        TransactionRequestDto dto = new TransactionRequestDto(10L, "Aluguel", new BigDecimal("1500"), null,
            PaymentMethod.PIX, null, true, null);
        com.tcc.monolito.entity.RecurringTransaction template = com.tcc.monolito.entity.RecurringTransaction.builder().id(7L).build();
        Transaction gerada = Transaction.builder().id(1L).recurringId(7L).type(TransactionType.EXPENSE).build();

        when(categoryService.findById(10L)).thenReturn(category);
        when(recurringService.create(any())).thenReturn(template);
        when(recurringService.materializeDue(currentUser.getId())).thenReturn(List.of(gerada));

        Transaction result = transactionService.save(dto, currentUser);

        assertThat(result).isSameAs(gerada);
    }
}
