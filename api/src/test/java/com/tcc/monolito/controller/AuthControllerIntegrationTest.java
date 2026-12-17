package com.tcc.monolito.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class AuthControllerIntegrationTest extends IntegrationTestBase {

    @Test
    void registroELogin_devolvemToken() throws Exception {
        String token = registerAndLogin();
        mvc.perform(auth(get(API + "/users/me"), token)).andExpect(status().isOk());
    }

    @Test
    void registro_comEmailDuplicado_devolve409() throws Exception {
        Map<String, String> user = Map.of("name", "A", "email", "duplicado@teste.com", "password", "Senha123!");
        mvc.perform(post(API + "/auth/register").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(user)))
            .andExpect(status().isCreated());
        mvc.perform(post(API + "/auth/register").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(user)))
            .andExpect(status().isConflict());
    }

    @Test
    void registro_comDadosInvalidos_devolve400() throws Exception {
        mvc.perform(post(API + "/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("name", "", "email", "nao-e-email", "password", ""))))
            .andExpect(status().isBadRequest());
    }

    @Test
    void registro_semEmailOuComSenhaCurta_devolve400() throws Exception {
        Map<String, String> semEmail = new java.util.HashMap<>();
        semEmail.put("name", "A");
        semEmail.put("password", "Senha123!");
        mvc.perform(post(API + "/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(semEmail)))
            .andExpect(status().isBadRequest());
        mvc.perform(post(API + "/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("name", "A", "email", "curta@teste.com", "password", "1234567"))))
            .andExpect(status().isBadRequest());
    }

    @Test
    void registro_naoExpoeSenhaNoToString() {
        var dto = new com.tcc.monolito.dto.UserRegisterRequestDto("A", "a@a.com", "Senha123!");
        org.assertj.core.api.Assertions.assertThat(dto.toString()).doesNotContain("Senha123!");
    }

    @Test
    void login_apos5TentativasNoMinuto_devolve429() throws Exception {
        String corpo = json.writeValueAsString(Map.of("email", "forca-bruta@teste.com", "password", "errada"));
        for (int i = 0; i < 5; i++) {
            mvc.perform(post(API + "/auth/login").contentType(MediaType.APPLICATION_JSON).content(corpo))
                .andExpect(status().isUnauthorized());
        }
        mvc.perform(post(API + "/auth/login").contentType(MediaType.APPLICATION_JSON).content(corpo))
            .andExpect(status().isTooManyRequests());
    }

    @Test
    void login_comSenhaErrada_devolve401() throws Exception {
        mvc.perform(post(API + "/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", "ninguem@teste.com", "password", "errada"))))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void rotaProtegida_semToken_devolve401() throws Exception {
        mvc.perform(get(API + "/transactions")).andExpect(status().isUnauthorized());
    }

    @Test
    void rotaProtegida_comTokenInvalido_devolve401() throws Exception {
        mvc.perform(get(API + "/transactions").header("Authorization", "Bearer token.invalido.aqui"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void documentacaoSwagger_ehPublica() throws Exception {
        mvc.perform(get("/v3/api-docs")).andExpect(status().isOk());
    }
}
