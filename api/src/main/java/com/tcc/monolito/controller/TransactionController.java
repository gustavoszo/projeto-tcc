package com.tcc.monolito.controller;

import com.tcc.monolito.config.ApiRoutes;
import com.tcc.monolito.dto.TransactionRequestDto;
import com.tcc.monolito.dto.TransactionResponseDto;
import com.tcc.monolito.entity.Transaction;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.service.RecurringTransactionService;
import com.tcc.monolito.service.TransactionService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import jakarta.validation.Valid;

@Tag(name = "Transactions", description = "Lançamentos financeiros do usuário")
@RequiredArgsConstructor
@RestController
@RequestMapping(ApiRoutes.V1 + "/transactions")
public class TransactionController {

    private final TransactionService transactionService;
    private final RecurringTransactionService recurringService;

    @Operation(summary = "Registra uma transação (type é derivado da categoria). Aceita meio de pagamento, parcelamento e recorrência")
    @PostMapping
    public ResponseEntity<TransactionResponseDto> save(
            @Valid @RequestBody TransactionRequestDto dto,
            @AuthenticationPrincipal User user) {

        Transaction entity = transactionService.save(dto, user);

        TransactionResponseDto responseDto = transactionService.toResponseDto(entity);

        return ResponseEntity.status(HttpStatus.CREATED).body(responseDto);
    }

    @Operation(summary = "Atualiza uma transação do usuário")
    @PutMapping("/{id}")
    public ResponseEntity<TransactionResponseDto> update(@PathVariable Long id,
                                                         @Valid @RequestBody TransactionRequestDto dto,
                                                         @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(transactionService.toResponseDto(transactionService.update(id, dto, user)));
    }

    @Operation(summary = "Lista as transações do usuário autenticado (mais recentes primeiro)")
    @GetMapping
    public ResponseEntity<java.util.List<TransactionResponseDto>> findByUser(@AuthenticationPrincipal User user) {
        // Gera antes as ocorrências recorrentes que já venceram (ex.: aluguel do mês).
        recurringService.materializeDue(user.getId());
        return ResponseEntity.ok(transactionService.findByUser(user));
    }

    @Operation(summary = "Remove uma transação do usuário")
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id,
                                       @RequestParam(defaultValue = "false") boolean allInstallments,
                                       @AuthenticationPrincipal User user) {
        transactionService.delete(id, user, allInstallments);
        return ResponseEntity.noContent().build();
    }
}
