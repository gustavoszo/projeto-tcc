package com.tcc.monolito.controller;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import com.tcc.monolito.config.ApiRoutes;
import com.tcc.monolito.dto.RecurringTransactionResponseDto;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.service.RecurringTransactionService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;

@Tag(name = "Recurring", description = "Pagamentos e recebimentos recorrentes (mensais)")
@RequiredArgsConstructor
@RestController
@RequestMapping(ApiRoutes.V1 + "/recurring-transactions")
public class RecurringTransactionController {

    private final RecurringTransactionService recurringService;

    @Operation(summary = "Lista as recorrências ativas do usuário")
    @GetMapping
    public ResponseEntity<List<RecurringTransactionResponseDto>> findActive(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(recurringService.findActive(user));
    }

    @Operation(summary = "Cancela uma recorrência (o que já foi lançado permanece)")
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> cancel(@PathVariable Long id, @AuthenticationPrincipal User user) {
        recurringService.cancel(id, user);
        return ResponseEntity.noContent().build();
    }
}
