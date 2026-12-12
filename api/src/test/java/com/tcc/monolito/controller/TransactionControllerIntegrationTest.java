package com.tcc.monolito.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import tools.jackson.databind.JsonNode;

class TransactionControllerIntegrationTest extends IntegrationTestBase {

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void crud_completoDeLancamento() throws Exception {
        String token = registerAndLogin();
        long cat = createCategory(token, "Mercado", "EXPENSE");
        long id = createTransaction(token, cat, "Compra do mês", "250.40");

        JsonNode lista = body(mvc.perform(auth(get(API + "/transactions"), token)).andExpect(status().isOk()));
        assertThat(lista.size()).isEqualTo(1);
        assertThat(lista.get(0).get("type").asString()).isEqualTo("EXPENSE");

        String ontem = LocalDate.now().minusDays(1).toString();
        mvc.perform(auth(put(API + "/transactions/" + id), token)
                .content(json.writeValueAsString(Map.of("categoryId", cat, "description", "Compra corrigida",
                    "value", "260.00", "date", ontem))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.description").value("Compra corrigida"))
            .andExpect(jsonPath("$.date").value(ontem));

        mvc.perform(auth(delete(API + "/transactions/" + id), token)).andExpect(status().isNoContent());
    }

    @Test
    void tipo_ehDerivadoDaCategoria() throws Exception {
        String token = registerAndLogin();
        long cat = createCategory(token, "Freela", "INCOME");
        mvc.perform(auth(post(API + "/transactions"), token)
                .content(json.writeValueAsString(Map.of("categoryId", cat, "description", "Projeto", "value", "800"))))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.type").value("INCOME"));
    }

    @Test
    void valorNegativo_devolve400() throws Exception {
        String token = registerAndLogin();
        long cat = createCategory(token, "Mercado", "EXPENSE");
        mvc.perform(auth(post(API + "/transactions"), token)
                .content(json.writeValueAsString(Map.of("categoryId", cat, "description", "X", "value", "-10"))))
            .andExpect(status().isBadRequest());
    }

    @Test
    void dataFutura_devolve400() throws Exception {
        String token = registerAndLogin();
        long cat = createCategory(token, "Mercado", "EXPENSE");
        mvc.perform(auth(post(API + "/transactions"), token)
                .content(json.writeValueAsString(Map.of("categoryId", cat, "description", "X", "value", "10",
                    "date", LocalDate.now().plusDays(5).toString()))))
            .andExpect(status().isBadRequest());
    }

    @Test
    void usuarioNaoAcessaLancamentoDeOutro() throws Exception {
        String dono = registerAndLogin();
        String outro = registerAndLogin();
        long cat = createCategory(dono, "Mercado", "EXPENSE");
        long id = createTransaction(dono, cat, "Compra", "50");

        JsonNode listaOutro = body(mvc.perform(auth(get(API + "/transactions"), outro)).andExpect(status().isOk()));
        assertThat(listaOutro.size()).isZero();
        mvc.perform(auth(delete(API + "/transactions/" + id), outro)).andExpect(status().isBadRequest());
    }

    @Test
    void idInexistente_devolve404() throws Exception {
        String token = registerAndLogin();
        mvc.perform(auth(delete(API + "/transactions/999999"), token)).andExpect(status().isNotFound());
    }

    @Test
    void descricao_ehGravadaCriptografadaNoBanco() throws Exception {
        String token = registerAndLogin();
        long cat = createCategory(token, "Saúde", "EXPENSE");
        long id = createTransaction(token, cat, "Consulta particular", "300");

        String gravado = jdbc.queryForObject("select description from transactions where id = ?", String.class, id);
        assertThat(gravado).startsWith("enc:").doesNotContain("Consulta");
    }
}
