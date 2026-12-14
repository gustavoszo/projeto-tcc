package com.tcc.monolito.controller;

import com.tcc.monolito.config.ApiRoutes;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import com.tcc.monolito.dto.BudgetRequestDto;
import com.tcc.monolito.dto.BudgetResponseDto;
import com.tcc.monolito.dto.BudgetUpdateDto;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.service.BudgetService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@Tag(name = "Budgets", description = "Orçamentos por categoria/mês/ano")
@RequiredArgsConstructor
@RestController
@RequestMapping(ApiRoutes.V1 + "/budgets")
public class BudgetController {

    private final BudgetService budgetService;

    @Operation(summary = "Cria um orçamento para uma categoria em um mês/ano")
    @PostMapping
    public ResponseEntity<Void> save(@Valid @RequestBody BudgetRequestDto dto, @AuthenticationPrincipal User user) {
        budgetService.save(dto, user);
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }

    @Operation(summary = "Lista os orçamentos do usuário num mês/ano, com o gasto atual calculado")
    @GetMapping
    public ResponseEntity<List<BudgetResponseDto>> findByPeriod(@RequestParam Integer month,
                                                                  @RequestParam Integer year,
                                                                  @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(budgetService.findByUserAndPeriod(user, month, year));
    }

    @Operation(summary = "Altera o limite de um orçamento do usuário")
    @PutMapping("/{id}")
    public ResponseEntity<Void> update(@PathVariable Long id, @Valid @RequestBody BudgetUpdateDto dto,
                                       @AuthenticationPrincipal User user) {
        budgetService.update(id, dto, user);
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Remove um orçamento do usuário")
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, @AuthenticationPrincipal User user) {
        budgetService.delete(id, user);
        return ResponseEntity.noContent().build();
    }

}
