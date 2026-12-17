package com.tcc.monolito.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.model.ToolContext;
import org.springframework.beans.factory.annotation.Autowired;

import com.tcc.monolito.ai.FinanceTools;

/**
 * Testa as ferramentas que a LLM pode acionar, chamando-as diretamente com o
 * mesmo ToolContext que o ChatService monta a partir do usuário autenticado.
 */
class FinanceToolsIntegrationTest extends IntegrationTestBase {

    @Autowired
    private FinanceTools tools;

    private ToolContext contextFor(String token, List<String> actions) throws Exception {
        long userId = body(mvc.perform(auth(get(API + "/users/me"), token)).andExpect(status().isOk())).get("id").asLong();
        Map<String, Object> ctx = new HashMap<>();
        ctx.put(FinanceTools.CTX_USER_ID, userId);
        ctx.put(FinanceTools.CTX_ACTIONS, actions);
        return new ToolContext(ctx);
    }

    @Test
    void registrarLancamento_criaTransacaoDoProprioUsuario() throws Exception {
        String token = registerAndLogin();
        List<String> actions = new ArrayList<>();
        ToolContext ctx = contextFor(token, actions);
        Long categoria = tools.listarCategorias(ctx).stream().filter(c -> c.nome().equals("Alimentação")).findFirst().orElseThrow().id();

        String r = tools.registrarLancamento(categoria, new BigDecimal("45.90"), "Almoço, cpf 123.456.789-09", null, ctx);

        assertThat(r).startsWith("Lançamento registrado");
        assertThat(actions).hasSize(1).first().asString().startsWith("TRANSACAO_CRIADA:");
        var lancamentos = tools.listarLancamentosRecentes(5, ctx);
        assertThat(lancamentos).hasSize(1);
        assertThat(lancamentos.get(0).descricao()).doesNotContain("123.456.789-09");
        assertThat(tools.consultarResumoFinanceiro(null, ctx).despesasDoMes()).isEqualByComparingTo("45.90");
    }

    @Test
    void resumo_saldoDisponivelDescontaOQueEstaGuardadoEmMetas() throws Exception {
        String token = registerAndLogin();
        long receita = createCategory(token, "Salario teste", "INCOME");
        createTransaction(token, receita, "Salário", "1000");
        long meta = body(mvc.perform(auth(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                .post(API + "/goals"), token)
                .content(json.writeValueAsString(Map.of("name", "Reserva", "type", "GOAL", "targetValue", "500"))))
            .andExpect(status().isCreated())).get("id").asLong();
        mvc.perform(auth(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                .post(API + "/goals/" + meta + "/deposit"), token)
                .content(json.writeValueAsString(Map.of("amount", "300"))))
            .andExpect(status().isOk());

        var resumo = tools.consultarResumoFinanceiro(null, contextFor(token, new ArrayList<>()));

        assertThat(resumo.guardadoEmMetas()).isEqualByComparingTo("300");
        assertThat(resumo.saldoDisponivel()).isEqualByComparingTo("700");
    }

    @Test
    void registrarLancamento_rejeitaValoresEDatasInvalidos() throws Exception {
        String token = registerAndLogin();
        ToolContext ctx = contextFor(token, new ArrayList<>());
        Long categoria = tools.listarCategorias(ctx).get(0).id();
        assertThat(tools.registrarLancamento(categoria, new BigDecimal("-5"), "x", null, ctx)).startsWith("Não registrado");
        assertThat(tools.registrarLancamento(categoria, BigDecimal.TEN, "x", "amanhã", ctx)).startsWith("Não registrado");
        assertThat(tools.registrarLancamento(categoria, BigDecimal.TEN, "x",
            LocalDate.now().plusDays(3).toString(), ctx)).startsWith("Não registrado");
        assertThat(tools.registrarLancamento(999999L, BigDecimal.TEN, "x", null, ctx)).startsWith("Não registrado");
    }

    @Test
    void ferramentas_enxergamApenasDadosDoUsuarioDoContexto() throws Exception {
        String dono = registerAndLogin();
        String outro = registerAndLogin();
        long cat = createCategory(dono, "Pets", "EXPENSE");
        createTransaction(dono, cat, "Ração", "80");

        ToolContext ctxOutro = contextFor(outro, new ArrayList<>());
        assertThat(tools.listarLancamentosRecentes(10, ctxOutro)).isEmpty();
        assertThat(tools.consultarOrcamentos("2026-01", ctxOutro)).isEmpty();
        // Categoria privada do dono não aparece para o outro usuário
        assertThat(tools.listarCategorias(ctxOutro)).noneMatch(c -> c.nome().equals("Pets"));
    }

    @Test
    void contextoSemUsuario_ehRejeitado() {
        ToolContext vazio = new ToolContext(Map.of());
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> tools.listarCategorias(vazio))
            .isInstanceOf(IllegalStateException.class);
    }
}
