package com.tcc.monolito.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
}
