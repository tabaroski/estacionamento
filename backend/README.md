# Backend

API do app do estacionamento: usuários, sessões com tarifa por tempo, pagamentos,
comandos do portão com log e ponte MQTT com o ESP32.
Node 22 + TypeScript + Fastify + PostgreSQL + MQTT.

## Modo demonstração (sem Docker)

Na raiz do repositório:

```bash
npm install
npm run demo
```

Sobe a API e o app em http://localhost:3000 com banco Postgres embutido (PGlite, em
`backend/.demo/`), broker MQTT em memória, ESP32 simulado e pagamentos simulados.
Cria as contas `cliente@demo.test` e `operador@demo.test` (senha `demo1234`).
Opções: `--zerar`, `--porta 3001`, `--vagas 40`.

## Desenvolvimento com Docker

Pré-requisitos: Node 22 ou mais novo e Docker Desktop.

```bash
# na raiz do repositório: banco e broker MQTT
docker compose up -d
npm install

cd backend
cp .env.example .env        # no Windows: copy .env.example .env
npm run criar-admin -- --email voce@email.com --nome "Seu Nome" --senha "uma-senha-forte"
npm run dev                 # API em http://localhost:3000/api
```

Em outro terminal, o ESP32 simulado (`npm run sim:esp32` dentro de `backend/`), e em
um terceiro o app com recarga automática (`npm run dev:app` na raiz, abre em
http://localhost:5173 e repassa `/api` para a porta 3000).

O arquivo `requisicoes.http` tem as chamadas prontas (extensão REST Client do VS Code).

## Scripts

| Comando | O que faz |
| --- | --- |
| `npm run demo` | Modo demonstração (na raiz, também compila o app) |
| `npm run dev` | API com recarga automática |
| `npm test` | Todos os testes (banco e broker em memória, não precisa de Docker) |
| `npm run typecheck` | Confere os tipos |
| `npm run migrar` | Aplica migrações pendentes (o servidor também faz isso ao iniciar) |
| `npm run criar-admin` | Cria um admin, ou promove quem já tem conta |
| `npm run sim:esp32` | ESP32 simulado (opções abaixo) |
| `npm run build` e `npm start` | Versão de produção |

### Opções do ESP32 simulado

| Opção | Simula |
| --- | --- |
| `--curso-s 6` | Tempo para abrir ou fechar por completo |
| `--fecha-sozinho 15` | Central fechando sozinha 15 s depois de abrir (fotocélula seguidora) |
| `--atraso-ms 7000` | Rede lenta: os comandos chegam vencidos e voltam `EXPIRADO` |
| `--mudo` | Placa travada: o backend registra `SEM_RESPOSTA` |
| `--aberto` | Começar com o portão aberto |

Use assim: `npm run sim:esp32 -- --mudo`.

## Variáveis de ambiente

Além das do `.env.example`:

| Variável | Padrão | O que é |
| --- | --- | --- |
| `VAGAS_TOTAL` | 30 | Vagas do pátio (conta das vagas livres) |
| `PAGAMENTO_PROVEDOR` | `demo` | Quem processa Pix e cartão. Por enquanto só `demo` (simulado); Mercado Pago na próxima etapa |
| `APP_PASTA` | vazio | Pasta do app compilado (`../app/dist`) para a API servir o app no mesmo endereço |

## Rotas

Todas com o prefixo `/api`.

| Método | Rota | Quem | O que faz |
| --- | --- | --- | --- |
| GET | `/saude` | Público | Banco, MQTT, provedor de pagamento e se é demonstração |
| POST | `/auth/cadastro` | Público | Cria cliente (nome, e-mail, celular, CPF, senha) |
| POST | `/auth/login` | Público | Devolve token de acesso (15 min) e de renovação (30 dias) |
| POST | `/auth/renovar` | Público | Troca o token de renovação por um par novo |
| POST | `/auth/sair` | Público | Invalida o token de renovação |
| GET | `/me` | Logado | Dados do usuário |
| GET | `/tarifa` | Público | Tarifa em vigor |
| GET | `/portao` | Logado | Estado, online/offline, último contato e vagas |
| POST | `/sessoes/entrada` | Logado | Abre o portão e começa a contar o tempo (504 se o portão não abrir) |
| GET | `/sessoes/atual` | Logado | Sessão aberta do usuário (ou `null`) e vagas |
| POST | `/sessoes/:id/saida` | Dono | Calcula o valor e espera o pagamento (ou libera, se não houver o que pagar) |
| POST | `/sessoes/:id/continuar` | Dono | "Ainda não vou sair": volta a contar o tempo |
| POST | `/sessoes/:id/pagamentos` | Dono | Pix (`{"metodo":"PIX"}`) ou cartão (`token` + 4 últimos dígitos) |
| GET | `/pagamentos/:id` | Dono | Situação do pagamento (o app consulta até o Pix ser pago) |
| POST | `/pagamentos/:id/simular-aprovacao` | Dono | Só no provedor `demo`: aprova o Pix |
| POST | `/sessoes/:id/abrir-saida` | Dono | Com a sessão paga, abre o portão e encerra |
| GET | `/sessoes/minhas` | Logado | Histórico de permanências |
| POST | `/comandos` | Operador e admin; cliente só FECHAR com sessão | Abre ou fecha e espera o resultado |
| GET | `/comandos/meus` | Logado | Últimos 50 comandos do usuário |
| GET | `/admin/resumo` | Operador e admin | Vagas, entradas e recebido hoje |
| GET | `/admin/sessoes` | Operador e admin | `?escopo=abertas` (padrão) ou `recentes` |
| POST | `/admin/sessoes/:id/encerrar` | Operador e admin | Encerra à mão, com motivo (ex.: saiu pelo controle) |
| GET | `/admin/pagamentos` | Operador e admin | Últimos 100 pagamentos |
| GET | `/admin/comandos` | Operador e admin | Log com filtros `de`, `ate`, `usuario`, `acao`, `status`, `limite` e `formato=csv` |
| PUT | `/admin/tarifa` | Admin | Nova tarifa (vale para as próximas entradas) |
| GET | `/admin/usuarios` | Admin | Lista de usuários |
| PATCH | `/admin/usuarios/:id` | Admin | Muda `papel` e/ou `ativo` |

Resposta de `POST /comandos` por resultado: `EXECUTADO` 200, `RECUSADO` 403,
`SEM_RESPOSTA` e `EXPIRADO` 504, `FALHOU` 502, comando repetido rápido demais 429.
Toda resposta traz o cabeçalho `x-agora` (hora do servidor em ms), que o app usa para
acertar o cronômetro.

## Sessão e cobrança

```
ATIVA ──Sair──► AGUARDANDO_PAGAMENTO ──pago──► PAGA ──abrir saída──► ENCERRADA
  ▲                    │                         │
  └──Ainda não vou sair┘                         └── prazo para sair venceu: volta a ATIVA
                                                     e cobra só a diferença
```

- R$ 8 por meia hora iniciada, sem tolerância; diária em aberto (configurável no painel).
- O valor fica congelado por 15 min depois de tocar em Sair; passou disso, recalcula.
- Depois de pago, o cliente tem 15 min (`janela de saída`) para sair.
- Se o portão não abrir na entrada, a sessão é cancelada e nada é cobrado.
- Uma tarifa nova vale para as próximas entradas; quem já está no pátio paga pela tarifa da entrada.

## Log de comandos

Todo comando é gravado antes de ir ao portão, inclusive os recusados, com três horários:

1. `enviado_em`: quando o app pediu.
2. `executado_em`: quando o ESP32 deu o pulso (vem no ack).
3. `movimentou_em`: primeira mudança dos reed switches depois disso.

`estado_antes` e `estado_depois` mostram o portão antes e depois. Comandos de entrada e
saída levam o `sessao_id`. O contrato com a placa está em
[`docs/contrato-mqtt.md`](../docs/contrato-mqtt.md).

## Estrutura

```
src/
  app.ts                 monta a API (usada pelo servidor, pela demonstração e pelos testes)
  servidor.ts            liga banco, MQTT e porta HTTP
  config.ts              variáveis de ambiente validadas
  db/                    acesso ao banco (Postgres e PGlite) e migrações
  auth/                  cadastro, login, tokens, CPF
  usuarios/              usuários e rotas de admin
  portao/                contrato MQTT, ponte, permissões, comandos e rotas
  sessoes/               tarifa, sessões (entrada, saída, pagamento) e rotas
  pagamentos/            provedores de pagamento (por enquanto o simulado)
  simulador/             ESP32 simulado
scripts/                 demo, migrar, criar-admin, sim:esp32
test/                    testes automáticos
```
