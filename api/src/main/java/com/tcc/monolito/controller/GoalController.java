package com.tcc.monolito.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import com.tcc.monolito.config.ApiRoutes;
import com.tcc.monolito.dto.GoalHistoryDto;
import com.tcc.monolito.dto.GoalMovementDto;
import com.tcc.monolito.dto.GoalRequestDto;
import com.tcc.monolito.dto.GoalResponseDto;
import com.tcc.monolito.dto.GoalUpdateDto;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.service.GoalService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@Tag(name = "Goals", description = "Metas (cofrinhos) e investimentos; o valor guardado é abatido do saldo")
@RequiredArgsConstructor
@RestController
@RequestMapping(ApiRoutes.V1 + "/goals")
public class GoalController {

    private final GoalService goalService;

    @Operation(summary = "Cria uma meta ou investimento")
    @PostMapping
    public ResponseEntity<GoalResponseDto> create(@Valid @RequestBody GoalRequestDto dto,
                                                  @AuthenticationPrincipal User user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(goalService.create(dto, user));
    }

    @Operation(summary = "Lista as metas e investimentos do usuário")
    @GetMapping
    public ResponseEntity<List<GoalResponseDto>> findAll(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(goalService.findByUser(user));
    }

    @Operation(summary = "Edita nome, valor alvo, prazo, ícone e cor da meta")
    @PutMapping("/{id}")
    public ResponseEntity<GoalResponseDto> update(@PathVariable Long id,
                                                  @Valid @RequestBody GoalUpdateDto dto,
                                                  @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(goalService.update(id, dto, user));
    }

    @Operation(summary = "Histórico de valores guardados e resgatados da meta")
    @GetMapping("/{id}/movements")
    public ResponseEntity<List<GoalHistoryDto>> history(@PathVariable Long id, @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(goalService.history(id, user));
    }

    @Operation(summary = "Guarda um valor na meta (sai do saldo disponível)")
    @PostMapping("/{id}/deposit")
    public ResponseEntity<GoalResponseDto> deposit(@PathVariable Long id,
                                                   @Valid @RequestBody GoalMovementDto dto,
                                                   @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(goalService.deposit(id, dto.amount(), user));
    }

    @Operation(summary = "Resgata um valor da meta (volta para o saldo disponível)")
    @PostMapping("/{id}/withdraw")
    public ResponseEntity<GoalResponseDto> withdraw(@PathVariable Long id,
                                                    @Valid @RequestBody GoalMovementDto dto,
                                                    @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(goalService.withdraw(id, dto.amount(), user));
    }

    @Operation(summary = "Exclui a meta; o valor guardado volta ao saldo")
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, @AuthenticationPrincipal User user) {
        goalService.delete(id, user);
        return ResponseEntity.noContent().build();
    }
}
