package com.tcc.monolito.config;

/**
 * Centraliza o prefixo de versionamento da API. Qualquer novo endpoint deve
 * usar ApiRoutes.V1 no @RequestMapping em vez de escrever "/api/v1" na mão,
 * para que uma futura v2 não exija caçar strings em cada controller.
 */
public final class ApiRoutes {

    public static final String V1 = "/api/v1";

    private ApiRoutes() {
    }
}
