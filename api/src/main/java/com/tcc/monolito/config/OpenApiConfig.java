package com.tcc.monolito.config;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeIn;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.info.Info;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import org.springframework.context.annotation.Configuration;

// Habilita o Swagger UI (springdoc-openapi) em /swagger-ui.html e o JSON da
// spec em /v3/api-docs. Todo endpoint exige "Authorization: Bearer <token>"
// por padrão (bearerAuth); os de login/registro removem essa exigência com
// @SecurityRequirements vazio no próprio controller.
@Configuration
@OpenAPIDefinition(
    info = @Info(
        title = "TCC - Backend API",
        version = "v1",
        description = "API de controle financeiro pessoal: categorias, transações e orçamentos por usuário."
    ),
    security = @SecurityRequirement(name = "bearerAuth")
)
@SecurityScheme(
    name = "bearerAuth",
    type = SecuritySchemeType.HTTP,
    scheme = "bearer",
    bearerFormat = "JWT",
    in = SecuritySchemeIn.HEADER
)
public class OpenApiConfig {
}
