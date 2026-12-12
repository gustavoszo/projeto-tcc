package com.tcc.monolito.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;

class UserControllerIntegrationTest extends IntegrationTestBase {

    @Test
    void atualizarNome() throws Exception {
        String token = registerAndLogin();
        mvc.perform(auth(put(API + "/users/me"), token).content(json.writeValueAsString(Map.of("name", "Novo Nome"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Novo Nome"));
    }

    @Test
    void exportarDados_trazLancamentosECategorias() throws Exception {
        String token = registerAndLogin();
        long cat = createCategory(token, "Pets", "EXPENSE");
        createTransaction(token, cat, "Ração", "120");

        JsonNode export = body(mvc.perform(auth(get(API + "/users/me/export"), token)).andExpect(status().isOk()));
        assertThat(export.get("lancamentos").size()).isEqualTo(1);
        assertThat(export.get("categorias").size()).isEqualTo(1);
        assertThat(export.get("usuario").get("email").asString()).contains("@teste.com");
    }

    @Test
    void excluirConta_removeTudoEInvalidaAcesso() throws Exception {
        String token = registerAndLogin();
        long cat = createCategory(token, "Pets", "EXPENSE");
        createTransaction(token, cat, "Ração", "120");

        mvc.perform(auth(delete(API + "/users/me"), token)).andExpect(status().isNoContent());
        // O token ainda é válido criptograficamente, mas o usuário não existe mais.
        mvc.perform(auth(get(API + "/users/me"), token)).andExpect(status().isUnauthorized());
    }
}
