# TCC Frontend (Angular)

Frontend em Angular (standalone, Signals, Angular Material) para consumir a API Spring Boot `tcc-api-main`.

## O que foi ajustado na API (backend)

Para o frontend funcionar, o backend precisou de 3 pequenas correções (já aplicadas na sua pasta `tcc-api-main`):

1. **Rota de login/registro**: o `SpringSecurityConfig` liberava `/v1/auth/**`, mas os controllers usam `/api/auth/**` — login e registro estavam bloqueados. Corrigido para `/api/auth/**`.
2. **CORS**: não havia configuração de CORS, então o navegador bloquearia toda chamada do Angular (`localhost:4200`) para a API (`localhost:8080`). Foi adicionado um `CorsConfigurationSource` liberando `http://localhost:4200`.
3. **Listagem/exclusão de transações**: `TransactionController` só tinha `POST`. Foram adicionados `GET /api/transactions` (lista as transações do usuário logado) e `DELETE /api/transactions/{id}`.

Se você publicar o frontend em outro endereço além de `localhost:4200`, adicione essa origem em `configuration.setAllowedOrigins(...)` no `SpringSecurityConfig`.

## Como rodar

Pré-requisitos: [Node.js LTS](https://nodejs.org/) instalado (inclui o `npm`).

```bash
# 1. instalar as dependências
npm install

# 2. rodar o frontend em modo desenvolvimento
npm start
```

Isso abre o projeto em `http://localhost:4200`. A API deve estar rodando em `http://localhost:8080` (padrão do `application.yaml`).

Se quiser gerar a versão de produção (arquivos estáticos otimizados):

```bash
npm run build
```

Os arquivos vão para `dist/tcc-frontend/`.

## Estrutura do projeto

```
src/app/
  core/                     # tudo que não é tela: infraestrutura
    guards/                 # authGuard (protege rotas) e guestGuard (bloqueia login se já autenticado)
    interceptors/           # auth.interceptor (anexa o JWT) e error.interceptor (trata erros HTTP)
    models/                 # interfaces TypeScript espelhando os DTOs da API
    services/               # um serviço HTTP por recurso da API + FinanceStoreService (estado compartilhado)
    utils/                  # decodificação de JWT (sem dependências externas)
  layout/
    main-layout/            # casca da aplicação autenticada: topo + navegação inferior (dock)
  features/
    auth/                   # login e registro (não usam o layout principal)
    ledger/                 # tela principal: lançar transação, orçamentos do mês, histórico, categorias
    analytics/              # gráficos (receitas x despesas, despesas por categoria) e alertas de orçamento
    assistant/              # chat com o assistente de IA (endpoint /api/chat)
  shared/
    components/             # confirm-dialog, not-found, chart (wrapper do Chart.js)
```

Cada tela (`features/*`) é standalone e carregada com lazy loading nas rotas (`app.routes.ts`), então o
JavaScript de uma tela só é baixado quando o usuário navega até ela.

## Autenticação

- O token JWT retornado por `POST /api/auth/login` é salvo no `localStorage`.
- O `authInterceptor` anexa `Authorization: Bearer <token>` em toda requisição (exceto login/registro).
- O `errorInterceptor` trata:
  - **401** fora do login → sessão expirada: desloga e redireciona para `/login`.
  - **401** no login → mensagem "e-mail ou senha inválidos".
  - **403** → mensagem de permissão negada.
  - **status 0** → API fora do ar / CORS bloqueado.
  - Demais erros → mostra a mensagem vinda do `ErrorMessage` da API (ou uma mensagem genérica) em um snackbar.
- `authGuard` protege as rotas internas; `guestGuard` impede acessar `/login` ou `/register` já logado.

## Sobre as telas

O protótipo (HTML/Tailwind) tinha 3 abas: **Ledger**, **Analytics** e **Assistant** — a navegação e o visual
(dock flutuante, cores, cards arredondados) foram recriados em Angular Material. Duas adaptações em relação
ao protótipo, necessárias para bater com a API real:

- O formulário de "lançamento rápido" pede uma **categoria** em vez de um campo "tipo" solto — o tipo
  (receita/despesa) é derivado da categoria escolhida no backend (`TransactionService`), então o cliente
  não pode enviar o tipo livremente.
- Como a API tem endpoints reais de **categorias** e **orçamentos**, essas ações entraram como diálogos
  dentro da aba Ledger (o protótipo era só uma simulação em memória, sem esses conceitos).

## Próximos passos sugeridos

- Trocar a chave da API do Google GenAI e a chave JWT no `application.yaml` da API por variáveis de
  ambiente antes de qualquer commit público — hoje elas estão hardcoded no arquivo.
- Adicionar testes (o projeto já vem com Karma/Jasmine configurado — `npm test`).
- Se for publicar em produção, ajustar `src/environments/environment.prod.ts` com a URL real da API.
