package com.tcc.monolito.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.YearMonth;
import java.util.Map;

import org.junit.jupiter.api.Test;

class BudgetControllerIntegrationTest extends IntegrationTestBase {

    @Test
    void orcamento_calculaGastoAtualDoMes() throws Exception {
        String token = registerAndLogin();
        long cat = createCategory(token, "Lazer", "EXPENSE");
        createTransaction(token, cat, "Cinema", "60");
        createTransaction(token, cat, "Show", "140");
        YearMonth agora = YearMonth.now();

        mvc.perform(auth(post(API + "/budgets"), token)
                .content(json.writeValueAsString(Map.of("categoryId", cat, "limitValue", "150",
                    "month", agora.getMonthValue(), "year", agora.getYear()))))
            .andExpect(status().isCreated());

        mvc.perform(auth(get(API + "/budgets?month=" + agora.getMonthValue() + "&year=" + agora.getYear()), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].currentSpent").value(200.0))
            .andExpect(jsonPath("$[0].limitValue").value(150.0));
    }

    @Test
    void orcamento_semParametros_devolve400() throws Exception {
        String token = registerAndLogin();
        mvc.perform(auth(get(API + "/budgets"), token)).andExpect(status().isBadRequest());
    }

    @Test
    void removerOrcamento() throws Exception {
        String token = registerAndLogin();
        long cat = createCategory(token, "Lazer", "EXPENSE");
        YearMonth agora = YearMonth.now();
        mvc.perform(auth(post(API + "/budgets"), token)
                .content(json.writeValueAsString(Map.of("categoryId", cat, "limitValue", "150",
                    "month", agora.getMonthValue(), "year", agora.getYear()))))
            .andExpect(status().isCreated());
        long id = body(mvc.perform(auth(get(API + "/budgets?month=" + agora.getMonthValue() + "&year=" + agora.getYear()), token)))
            .get(0).get("id").asLong();
        mvc.perform(auth(delete(API + "/budgets/" + id), token)).andExpect(status().isNoContent());
    }

    private org.springframework.test.web.servlet.ResultActions criarOrcamento(String token, long cat, int mes, int ano) throws Exception {
        return mvc.perform(auth(post(API + "/budgets"), token)
            .content(json.writeValueAsString(Map.of("categoryId", cat, "limitValue", "150", "month", mes, "year", ano))));
    }

    @Test
    void orcamento_mesInvalido_devolve400() throws Exception {
        String token = registerAndLogin();
        long cat = createCategory(token, "Mercado", "EXPENSE");
        criarOrcamento(token, cat, 13, 2026).andExpect(status().isBadRequest());
        criarOrcamento(token, cat, 0, 2026).andExpect(status().isBadRequest());
    }

    @Test
    void orcamento_deCategoriaDeReceita_devolve400() throws Exception {
        String token = registerAndLogin();
        long cat = createCategory(token, "Freelance", "INCOME");
        criarOrcamento(token, cat, 6, 2026).andExpect(status().isBadRequest());
    }

    @Test
    void orcamento_duplicado_devolve409() throws Exception {
        String token = registerAndLogin();
        long cat = createCategory(token, "Transporte", "EXPENSE");
        criarOrcamento(token, cat, 6, 2026).andExpect(status().isCreated());
        criarOrcamento(token, cat, 6, 2026).andExpect(status().isConflict());
    }

    @Test
    void orcamento_deOutroUsuario_devolve404() throws Exception {
        String dono = registerAndLogin();
        String outro = registerAndLogin();
        long cat = createCategory(dono, "Streaming", "EXPENSE");
        criarOrcamento(dono, cat, 6, 2026).andExpect(status().isCreated());
        long id = body(mvc.perform(auth(get(API + "/budgets?month=6&year=2026"), dono))).get(0).get("id").asLong();
        mvc.perform(auth(delete(API + "/budgets/" + id), outro)).andExpect(status().isNotFound());
    }


    private tools.jackson.databind.JsonNode orcamentosDe(String token, int mes, int ano) throws Exception {
        return body(mvc.perform(auth(get(API + "/budgets?month=" + mes + "&year=" + ano), token)).andExpect(status().isOk()));
    }

    @Test
    void mesNovo_herdaOrcamentosDoMesAnterior() throws Exception {
        String token = registerAndLogin();
        long cat = createCategory(token, "Mercado R", "EXPENSE");
        criarOrcamento(token, cat, 3, 2030).andExpect(status().isCreated());

        // abrir um mês nunca visto, dois meses depois, copia o orçamento
        var abril = orcamentosDe(token, 5, 2030);
        org.assertj.core.api.Assertions.assertThat(abril.size()).isEqualTo(1);
        org.assertj.core.api.Assertions.assertThat(abril.get(0).get("limitValue").decimalValue()).isEqualByComparingTo("150");
        // abrir de novo não duplica
        org.assertj.core.api.Assertions.assertThat(orcamentosDe(token, 5, 2030).size()).isEqualTo(1);
    }

    @Test
    void editarLimite_valeDoMesEmDiante_eNaoAlteraOPassado() throws Exception {
        String token = registerAndLogin();
        long cat = createCategory(token, "Lazer R", "EXPENSE");
        criarOrcamento(token, cat, 1, 2031).andExpect(status().isCreated());
        orcamentosDe(token, 2, 2031);
        orcamentosDe(token, 3, 2031);
        long idFev = orcamentosDe(token, 2, 2031).get(0).get("id").asLong();

        mvc.perform(auth(put(API + "/budgets/" + idFev), token).content("{\"limitValue\":400}"))
            .andExpect(status().isNoContent());

        org.assertj.core.api.Assertions.assertThat(orcamentosDe(token, 1, 2031).get(0).get("limitValue").decimalValue()).isEqualByComparingTo("150");
        org.assertj.core.api.Assertions.assertThat(orcamentosDe(token, 2, 2031).get(0).get("limitValue").decimalValue()).isEqualByComparingTo("400");
        org.assertj.core.api.Assertions.assertThat(orcamentosDe(token, 3, 2031).get(0).get("limitValue").decimalValue()).isEqualByComparingTo("400");
        // mês ainda não aberto herda o valor novo
        org.assertj.core.api.Assertions.assertThat(orcamentosDe(token, 8, 2031).get(0).get("limitValue").decimalValue()).isEqualByComparingTo("400");
    }

    @Test
    void remover_valeDoMesEmDiante_eMesVazioNaoVoltaARepetir() throws Exception {
        String token = registerAndLogin();
        long cat = createCategory(token, "Streaming R", "EXPENSE");
        criarOrcamento(token, cat, 1, 2032).andExpect(status().isCreated());
        orcamentosDe(token, 2, 2032);
        long idFev = orcamentosDe(token, 2, 2032).get(0).get("id").asLong();

        mvc.perform(auth(delete(API + "/budgets/" + idFev), token)).andExpect(status().isNoContent());

        org.assertj.core.api.Assertions.assertThat(orcamentosDe(token, 1, 2032).size()).isEqualTo(1);
        org.assertj.core.api.Assertions.assertThat(orcamentosDe(token, 2, 2032).size()).isZero();
        org.assertj.core.api.Assertions.assertThat(orcamentosDe(token, 6, 2032).size()).isZero();
    }

    @Test
    void criar_valeDoMesEmDiante_nosMesesJaAbertos() throws Exception {
        String token = registerAndLogin();
        long cat = createCategory(token, "Academia R", "EXPENSE");
        orcamentosDe(token, 4, 2033); // abre abril vazio
        criarOrcamento(token, cat, 2, 2033).andExpect(status().isCreated());
        org.assertj.core.api.Assertions.assertThat(orcamentosDe(token, 4, 2033).size()).isEqualTo(1);
        org.assertj.core.api.Assertions.assertThat(orcamentosDe(token, 1, 2033).size()).isZero();
    }

    @Test
    void aberturasSimultaneas_naoDuplicamOrcamentos() throws Exception {
        String token = registerAndLogin();
        long cat = createCategory(token, "Concorrencia R", "EXPENSE");
        criarOrcamento(token, cat, 1, 2034).andExpect(status().isCreated());
        var pool = java.util.concurrent.Executors.newFixedThreadPool(6);
        java.util.List<java.util.concurrent.Future<Integer>> fs = new java.util.ArrayList<>();
        for (int i = 0; i < 6; i++) {
            fs.add(pool.submit(() -> {
                try { return orcamentosDe(token, 2, 2034).size(); } catch (Exception e) { return -1; }
            }));
        }
        for (var f : fs) org.assertj.core.api.Assertions.assertThat(f.get()).isEqualTo(1);
        pool.shutdown();
        org.assertj.core.api.Assertions.assertThat(orcamentosDe(token, 2, 2034).size()).isEqualTo(1);
    }
}
