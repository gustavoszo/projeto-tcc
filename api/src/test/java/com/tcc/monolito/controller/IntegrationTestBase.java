package com.tcc.monolito.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.tcc.monolito.ai.AiClient;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Base dos testes de integração: sobe a aplicação inteira (segurança, JPA,
 * controllers) com banco H2 em memória. A LLM é simulada (AiClient mockado),
 * para que os testes sejam determinísticos e não dependam de rede.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
abstract class IntegrationTestBase {

    protected static final String API = "/api/v1";

    @Autowired
    protected MockMvc mvc;

    @Autowired
    protected ObjectMapper json;

    @MockitoBean
    protected AiClient aiClient;

    /** Cadastra um usuário novo (e-mail único) e devolve o JWT. */
    protected String registerAndLogin() throws Exception {
        String email = "user-" + UUID.randomUUID() + "@teste.com";
        mvc.perform(post(API + "/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("name", "Usuário Teste", "email", email, "password", "Senha123!"))))
            .andExpect(status().isCreated());
        return mvc.perform(post(API + "/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", email, "password", "Senha123!"))))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
    }

    protected MockHttpServletRequestBuilder auth(MockHttpServletRequestBuilder builder, String token) {
        return builder.header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON);
    }

    protected JsonNode body(org.springframework.test.web.servlet.ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString());
    }

    protected long createCategory(String token, String name, String type) throws Exception {
        return body(mvc.perform(auth(post(API + "/categories"), token)
                .content(json.writeValueAsString(Map.of("name", name, "type", type))))
            .andExpect(status().isCreated())).get("id").asLong();
    }

    protected long createTransaction(String token, long categoryId, String description, String value) throws Exception {
        return body(mvc.perform(auth(post(API + "/transactions"), token)
                .content(json.writeValueAsString(Map.of("categoryId", categoryId, "description", description, "value", value))))
            .andExpect(status().isCreated())).get("id").asLong();
    }
}
