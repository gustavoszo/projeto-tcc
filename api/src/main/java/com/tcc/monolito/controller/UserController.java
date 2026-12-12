package com.tcc.monolito.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.tcc.monolito.config.ApiRoutes;
import com.tcc.monolito.dto.UserDataExportDto;
import com.tcc.monolito.dto.UserProfileDto;
import com.tcc.monolito.dto.UserUpdateRequestDto;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.service.AccountService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@Tag(name = "Users", description = "Perfil do usuário e direitos do titular (LGPD)")
@RequiredArgsConstructor
@RestController
@RequestMapping(ApiRoutes.V1 + "/users/me")
public class UserController {

    private final AccountService accountService;

    @Operation(summary = "Retorna o perfil do usuário autenticado")
    @GetMapping
    public UserProfileDto me(@AuthenticationPrincipal User user) {
        return accountService.profile(user);
    }

    @Operation(summary = "Atualiza o nome do usuário")
    @PutMapping
    public UserProfileDto update(@Valid @RequestBody UserUpdateRequestDto dto, @AuthenticationPrincipal User user) {
        return accountService.updateName(user, dto.name());
    }

    @Operation(summary = "Exporta todos os dados do usuário em JSON (acesso e portabilidade)")
    @GetMapping("/export")
    public UserDataExportDto export(@AuthenticationPrincipal User user) {
        return accountService.export(user);
    }

    @Operation(summary = "Exclui a conta e todos os dados do usuário")
    @DeleteMapping
    public ResponseEntity<Void> delete(@AuthenticationPrincipal User user) {
        accountService.deleteAccount(user);
        return ResponseEntity.noContent().build();
    }
}
