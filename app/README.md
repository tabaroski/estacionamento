# App (PWA) e painel do operador

React 19 + TypeScript + Vite, com a identidade da AV: fundo preto, amarelo e branco,
Bebas Neue nos títulos e números, Montserrat no texto. As telas seguem o canvas de design
aprovado.

## Rodar

O jeito mais simples é o modo demonstração, na raiz do repositório:

```bash
npm install
npm run demo        # compila o app e sobe tudo em http://localhost:3000
```

Para mexer no código com recarga automática, deixe a API rodando na porta 3000
(`npm run demo` ou `npm run dev` no backend) e, em outro terminal, na raiz:

```bash
npm run dev:app     # http://localhost:5173, repassa /api para a porta 3000
```

| Comando (dentro de `app/`) | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Confere os tipos e gera `dist/` (a API serve essa pasta) |
| `npm test` | Testes das regras do app (valor, telas, cartão) |
| `npm run typecheck` | Confere os tipos |

## Telas

Cliente (celular): login, criar conta, início (portão, vagas e preços), sessão aberta
(cronômetro e valor), pagamento, Pix, cartão, pagamento aprovado (prazo para sair),
até logo e histórico.

Painel (`/painel`, operador e admin): sessões no pátio e resumo do dia, log de comandos
com filtros e CSV, pagamentos, tarifa com simulação de preços e usuários. Abrir e fechar
o portão fica no topo de todas as páginas.

O app consulta a API a cada 2 a 3 s; a tela certa depende da situação da sessão
(`src/fluxo.ts`), então recarregar a página ou abrir em outro aparelho continua de onde parou.

## Demonstração x produção

- Com o provedor `demo`, as telas de pagamento mostram o selo **Demonstração**, o QR code
  do Pix é inválido de propósito e o formulário de cartão nunca envia o número: só um
  código aleatório e os 4 últimos dígitos.
- Na etapa do Mercado Pago, o formulário de cartão vira o do Mercado Pago (o número vai
  direto para eles) e o Pix passa a ser confirmado pelo webhook.
- O WhatsApp do botão "Falar com o estacionamento" fica em `src/contato.ts`
  (o da placa, a confirmar).
- Instalar na tela inicial (PWA) e copiar com um toque exigem HTTPS; pelo IP da rede local
  o app funciona normalmente no navegador, e o copia e cola usa o método alternativo.

## Estrutura

```
src/
  main.tsx, App.tsx      entrada e escolha da área (login, cliente ou painel)
  api.ts                 chamadas à API, tokens e renovação do login
  login.tsx              contexto de login
  fluxo.ts               qual tela mostrar para cada situação da sessão
  formatos.ts            dinheiro, tempo, máscaras e a mesma conta de valor do backend
  relogio.ts             hora do servidor (cronômetro certo mesmo com o relógio do celular errado)
  telas/                 telas do cliente
  painel/                painel do operador
  componentes/           peças comuns e ícones
  estilos.css            identidade visual
public/                  logo, ícones e manifesto do PWA
test/                    testes
```
