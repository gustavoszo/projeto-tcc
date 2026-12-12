package com.tcc.monolito.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;

class CategoryControllerIntegrationTest extends IntegrationTestBase {

    @Test
    void usuarioNovo_jaEnxergaCategoriasPadrao() throws Exception {
        String token = registerAndLogin();
        JsonNode categorias = body(mvc.perform(auth(get(API + "/categories"), token)).andExpect(status().isOk()));
        assertThat(categorias.size()).isGreaterThanOrEqualTo(10);
        assertThat(categorias.get(0).get("isDefault").asBoolean()).isTrue();
    }

    @Test
    void criarERemoverCategoriaPropria() throws Exception {
        String token = registerAndLogin();
        long id = createCategory(token, "Pets", "EXPENSE");
        mvc.perform(auth(delete(API + "/categories/" + id), token)).andExpect(status().isNoContent());
    }

    @Test
    void naoRemoveCategoriaComLancamentos() throws Exception {
        String token = registerAndLogin();
        long id = createCategory(token, "Academia", "EXPENSE");
        createTransaction(token, id, "Mensalidade", "99.90");
        mvc.perform(auth(delete(API + "/categories/" + id), token)).andExpect(status().isBadRequest());
    }

    @Test
    void naoRemoveCategoriaDeOutroUsuario() throws Exception {
        String dono = registerAndLogin();
        String outro = registerAndLogin();
        long id = createCategory(dono, "Viagem", "EXPENSE");
        mvc.perform(auth(delete(API + "/categories/" + id), outro)).andExpect(status().isBadRequest());
    }
}
