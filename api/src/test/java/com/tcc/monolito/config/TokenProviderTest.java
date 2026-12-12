package com.tcc.monolito.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
class TokenProviderTest {

    private static final String EMAIL = "gustavo@teste.com";

    @Mock
    private Authentication authentication;

    @Mock
    private UserDetails userDetails;

    private TokenProvider tokenProvider;

    @BeforeEach
    void setUp() {
        tokenProvider = new TokenProvider();
        // @Value não é resolvido fora do contexto Spring — injetado manualmente no teste.
        ReflectionTestUtils.setField(tokenProvider, "expirationTime", 900000L);
        ReflectionTestUtils.setField(tokenProvider, "key", "chave-de-teste-bem-secreta");
    }

    @Test
    void generateToken_deveGerarUmTokenValidoComOUsernameCorreto() {
        when(authentication.getPrincipal()).thenReturn(userDetails);
        when(userDetails.getUsername()).thenReturn(EMAIL);

        String token = tokenProvider.generateToken(authentication);

        assertThat(token).isNotBlank();
        assertThat(tokenProvider.isTokenValid(token)).isTrue();
        assertThat(tokenProvider.getUsernameFromToken(token)).isEqualTo(EMAIL);
    }

    @Test
    void isTokenValid_deveRetornarFalso_paraTokenInvalido() {
        assertThat(tokenProvider.isTokenValid("token-invalido")).isFalse();
    }

    @Test
    void getUsernameFromToken_deveRetornarNulo_paraTokenInvalido() {
        assertThat(tokenProvider.getUsernameFromToken("token-invalido")).isNull();
    }

    @Test
    void isTokenValid_deveRetornarFalso_paraTokenAssinadoComOutraChave() {
        when(authentication.getPrincipal()).thenReturn(userDetails);
        when(userDetails.getUsername()).thenReturn(EMAIL);
        String token = tokenProvider.generateToken(authentication);

        TokenProvider outroProvider = new TokenProvider();
        ReflectionTestUtils.setField(outroProvider, "expirationTime", 900000L);
        ReflectionTestUtils.setField(outroProvider, "key", "outra-chave-diferente");

        assertThat(outroProvider.isTokenValid(token)).isFalse();
    }
}
