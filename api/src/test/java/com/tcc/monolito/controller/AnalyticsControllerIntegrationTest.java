package com.tcc.monolito.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.tcc.monolito.ai.AiUnavailableException;
import com.tcc.monolito.ai.AnalysisResult;
import com.tcc.monolito.dto.CategorySuggestionDto;

import tools.jackson.databind.JsonNode;

class AnalyticsControllerIntegrationTest extends IntegrationTestBase {

    @Test
    void resumo_calculaTotaisDoMes() throws Exception {
        String token = registerAndLogin();
        long salario = createCategory(token, "Salário X", "INCOME");
        long mercado = createCategory(token, "Mercado X", "EXPENSE");
        createTransaction(token, salario, "Salário", "3000");
        createTransaction(token, mercado, "Compras", "750");

        JsonNode r = body(mvc.perform(auth(get(API + "/analytics/summary"), token)).andExpect(status().isOk()));
        assertThat(r.get("receitasDoMes").decimalValue()).isEqualByComparingTo("3000");
        assertThat(r.get("despesasDoMes").decimalValue()).isEqualByComparingTo("750");
        assertThat(r.get("comprometimentoPercentual").asInt()).isEqualTo(25);
    }

    @Test
    void insights_usaSaidaDaIA_eDescartaAnomaliaInventada() throws Exception {
        String token = registerAndLogin();
        long salario = createCategory(token, "Salário Y", "INCOME");
        long mercado = createCategory(token, "Mercado Y", "EXPENSE");
        createTransaction(token, salario, "Salário", "3000");
        long gasto = createTransaction(token, mercado, "Compras", "750");

        when(aiClient.structured(anyString(), anyString(), eq(AnalysisResult.class))).thenReturn(new AnalysisResult(
            AnalysisResult.NivelRisco.BAIXO, "Gastos sob controle.",
            List.of(new AnalysisResult.Anomalia(gasto, "Mercado Y", null, "teste"),
                    new AnalysisResult.Anomalia(987654L, "Inventada", null, "não existe")),
            List.of("Continue assim.")));

        JsonNode r = body(mvc.perform(auth(get(API + "/analytics/insights"), token)).andExpect(status().isOk()));
        assertThat(r.get("origem").asString()).isEqualTo("IA");
        assertThat(r.get("analise").get("risco").asString()).isEqualTo("BAIXO");
        assertThat(r.get("analise").get("anomalias").size()).isEqualTo(1);
    }

    @Test
    void insights_repetidoSemMudancas_chamaALLMUmaVez_eRefazAposNovoLancamento() throws Exception {
        String token = registerAndLogin();
        long salario = createCategory(token, "Salário Z", "INCOME");
        long mercado = createCategory(token, "Mercado Z", "EXPENSE");
        createTransaction(token, salario, "Salário", "3000");
        createTransaction(token, mercado, "Compras", "750");
        when(aiClient.structured(anyString(), anyString(), eq(AnalysisResult.class))).thenReturn(new AnalysisResult(
            AnalysisResult.NivelRisco.BAIXO, "Ok.", List.of(), List.of()));

        for (int i = 0; i < 3; i++) {
            mvc.perform(auth(get(API + "/analytics/insights"), token)).andExpect(status().isOk());
        }
        org.mockito.Mockito.verify(aiClient, org.mockito.Mockito.times(1))
            .structured(anyString(), anyString(), eq(AnalysisResult.class));

        createTransaction(token, mercado, "Mais compras", "50");
        mvc.perform(auth(get(API + "/analytics/insights"), token)).andExpect(status().isOk());
        org.mockito.Mockito.verify(aiClient, org.mockito.Mockito.times(2))
            .structured(anyString(), anyString(), eq(AnalysisResult.class));
    }

    @Test
    void insights_semIA_usaRegrasDeContingencia() throws Exception {
        String token = registerAndLogin();
        long salario = createCategory(token, "Salário Z", "INCOME");
        long contas = createCategory(token, "Contas Z", "EXPENSE");
        createTransaction(token, salario, "Salário", "1000");
        createTransaction(token, contas, "Aluguel", "1200");

        when(aiClient.structured(anyString(), anyString(), eq(AnalysisResult.class)))
            .thenThrow(new AiUnavailableException("indisponível", null));

        JsonNode r = body(mvc.perform(auth(get(API + "/analytics/insights"), token)).andExpect(status().isOk()));
        assertThat(r.get("origem").asString()).isEqualTo("REGRAS");
        assertThat(r.get("tentativas").asInt()).isEqualTo(2);
        assertThat(r.get("analise").get("risco").asString()).isEqualTo("ALTO");
    }

    @Test
    void mesInvalido_devolve400() throws Exception {
        String token = registerAndLogin();
        mvc.perform(auth(get(API + "/analytics/summary?month=13&year=2026"), token)).andExpect(status().isBadRequest());
    }

    @Test
    void categorizacao_devolveCategoriaSugerida() throws Exception {
        String token = registerAndLogin();
        long mercado = createCategory(token, "Supermercado", "EXPENSE");
        when(aiClient.structured(anyString(), anyString(), eq(CategorySuggestionDto.LlmChoice.class)))
            .thenReturn(new CategorySuggestionDto.LlmChoice(mercado));

        JsonNode r = body(mvc.perform(auth(post(API + "/analytics/categorize"), token)
                .content(json.writeValueAsString(Map.of("description", "Compra no Carrefour"))))
            .andExpect(status().isOk()));
        assertThat(r.get("categoryId").asLong()).isEqualTo(mercado);
        assertThat(r.get("origem").asString()).isEqualTo("IA");
    }
}
