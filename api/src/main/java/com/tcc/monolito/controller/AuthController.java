package com.tcc.monolito.controller;

import java.time.Duration;

import com.tcc.monolito.config.ApiRoutes;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.tcc.monolito.config.RateLimiter;
import com.tcc.monolito.config.TokenProvider;
import com.tcc.monolito.dto.LoginRequestDto;
import com.tcc.monolito.dto.UserRegisterRequestDto;
import com.tcc.monolito.dto.UserRegisterResponseDto;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.service.UserService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@Tag(name = "Auth", description = "Registro e login de usuários")
@RestController
@RequestMapping(ApiRoutes.V1 + "/auth")
@RequiredArgsConstructor
public class AuthController {
    
    private final AuthenticationManager authenticationManager;
    private final TokenProvider tokenProvider; 

    private final UserService userService;
    private final RateLimiter rateLimiter;

    @Operation(summary = "Autentica o usuário e retorna um JWT")
    @SecurityRequirements
    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequestDto dto) {
        rateLimiter.check("login:" + dto.getEmail().trim().toLowerCase(), 5, Duration.ofMinutes(1),
            "Muitas tentativas de login. Aguarde um minuto e tente novamente.");
        try
        {
            Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(dto.getEmail(), dto.getPassword()));

            String token = tokenProvider.generateToken(authentication);
            return ResponseEntity.ok(token);
        } catch (BadCredentialsException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Credenciais inválidas");
        }
    }

    @Operation(summary = "Cria um novo usuário")
    @SecurityRequirements
    @PostMapping("/register")
    public ResponseEntity<UserRegisterResponseDto> register(@Valid @RequestBody UserRegisterRequestDto dto) {
        User user = userService.save(User.builder()
            .name(dto.getName())
            .email(dto.getEmail())
            .password(dto.getPassword())
            .build());

        UserRegisterResponseDto responseDto = new UserRegisterResponseDto(user.getId(), user.getName(), user.getEmail());
        return ResponseEntity.status(HttpStatus.CREATED).body(responseDto);
    }

}
