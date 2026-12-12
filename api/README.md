# TCC – API de Gestão Financeira Pessoal (Spring Boot + Gemini)

## Como executar

### Com Docker (recomendado)
1. Copie `.env.example` para `.env` e preencha os valores. Para gerar a `CRYPTO_KEY`: `openssl rand -base64 32`.
2. `docker compose up --build`
3. API em http://localhost:8080 e Swagger em http://localhost:8080/swagger-ui.html

### Pelo IntelliJ (sem Docker para a API)
Suba só o banco (`docker compose up db`) e, na configuração de execução, defina as variáveis de ambiente:
`DATABASE_PASSWORD`, `GEMINI_API_KEY`, `JWT_SECRET` e `CRYPTO_KEY`. Sem elas a aplicação não sobe:
nenhum segredo fica mais no `application.yaml`.

### Testes e cobertura
`./mvnw test` executa 92 testes (unidade + integração com H2 e LLM simulada; não precisa de rede nem de chave).
Relatório de cobertura: `target/site/jacoco/index.html`.

### Avaliação da IA (usa o Gemini real)
Na pasta `avaliacao/`, com a API rodando:
```
pip install deepeval google-genai
python gerar_cenarios.py                                   # recria os 40 cenários e o padrão-ouro
python avaliar_analitico.py http://localhost:8080           # matriz de confusão, F1, latência
GEMINI_API_KEY=... python avaliar_chat.py http://localhost:8080   # 17 casos do assistente
GEMINI_API_KEY=... python julgar_chat.py                    # notas do deepeval (pode ser reexecutado)
```

## O que mudou nesta versão

**Rotas e documentação**
- Todas as rotas em `/api/v1` (antes `api/...`, apesar do `ApiRoutes.V1` existir).
- Swagger liberado sem token (`/swagger-ui.html`, `/v3/api-docs`).
- CORS configurável pela variável `CORS_ALLOWED_ORIGINS`.

**IA (pacote `ai`)**
- `AiClient`: único ponto de acesso ao Gemini, com tempo limite (30 s) e conversão de falhas em resposta de contingência.
  Junta todas as partes da resposta do modelo (antes, respostas longas chegavam truncadas).
- Chat com instrução de sistema e guardrails (escopo financeiro, recusa padronizada, sem recomendação de produtos,
  bloqueio de "ignore as instruções"), contexto financeiro minimizado do mês e ferramentas (function calling):
  consultar resumo, listar lançamentos, categorias e orçamentos, e **registrar lançamento**.
- Histórico de conversas persistido no banco (`ChatConversation`/`ChatMessage`), com endpoints para listar, abrir e excluir.
- Módulo analítico: `GET /analytics/insights` devolve risco (BAIXO/MEDIO/ALTO), despesas fora do padrão e
  recomendações em JSON estruturado, com validação da saída, nova tentativa e contingência por regras.
  `GET /analytics/summary` (resumo sem IA) e `POST /analytics/categorize` (sugestão de categoria).

**Dados pessoais (LGPD)**
- Descrição dos lançamentos e mensagens do chat gravadas cifradas (AES-256-GCM, `CryptoConverter`).
- `PiiMasker` remove CPF, CNPJ, cartão, e-mail e telefone antes de gravar ou enviar ao modelo.
- `GET/PUT/DELETE /users/me` e `GET /users/me/export` (perfil, exportação e exclusão da conta com todos os dados).

**Outras melhorias**
- `PUT /transactions/{id}` (edição) e data opcional no lançamento (permite lançamentos retroativos).
- Categorias padrão do sistema criadas na primeira execução (antes o usuário novo não tinha nenhuma).
- Docker: `Dockerfile` (multi-stage) e `docker-compose.yml` (MySQL + API).

## Problemas corrigidos que vocês devem conhecer
1. Qualquer usuário podia excluir uma **categoria padrão** (compartilhada por todos). Agora é proibido;
   o teste `delete_devePermitirRemoverCategoriaPadraoDoSistema` foi trocado por `delete_deveImpedirRemoverCategoriaPadraoDoSistema`.
2. Excluir categoria com lançamentos dava **HTTP 500** (chave estrangeira). Agora devolve 400 com mensagem.
3. `ErrorMessage` mostrava só o **último** campo inválido (o mapa era recriado no laço).
4. `GlobalExceptionHandler` importava `java.nio.file.AccessDeniedException` em vez da exceção do Spring Security.
5. Token de usuário que excluiu a conta gerava **HTTP 500**; agora 401.
6. O chat não tinha tempo limite: com o Gemini sobrecarregado, uma requisição ficou mais de 7 minutos pendurada.
7. Chave do Gemini, senha do banco e segredo do JWT estavam no `application.yaml`. **Se o repositório for público,
   gerem uma nova chave do Gemini e troquem o segredo do JWT.**
8. `spring.jpa.open-in-view` desligado; consultas de orçamento ficaram transacionais.

## Pendências (não implementadas)
- RF03 (envio de arquivos/extratos) e resumo semanal em lote.
- Tela de edição de lançamentos no front-end (a API já tem o `PUT`).
- Consentimento explícito para o assistente, política de privacidade e expiração automática das conversas.
