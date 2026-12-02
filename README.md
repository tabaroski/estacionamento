# Estacionamento AV

App para o cliente entrar, sair e pagar pelo celular, com o portão acionado
pelo app e cada comando registrado em log.

| Pasta | O que é | Situação |
| --- | --- | --- |
| [`backend/`](backend/) | API: usuários, sessões, tarifa, pagamentos, comandos do portão, log, ponte MQTT | MVP pronto |
| [`app/`](app/) | PWA do cliente e painel do operador | MVP pronto |
| [`firmware/`](firmware/) | ESP32 no portão | Etapa final (depois de conferir a central) |
| [`docs/`](docs/) | Contrato MQTT entre backend e portão | Pronto |

Enquanto o hardware não chega, o backend conversa com um **ESP32 simulado** que
segue o mesmo [contrato MQTT](docs/contrato-mqtt.md) que o firmware vai cumprir.

## Demonstração (MVP)

Um comando sobe tudo no seu computador: API, app, banco, broker MQTT e o portão
simulado. Não precisa de Docker.

Pré-requisito: [Node.js 22 ou mais novo](https://nodejs.org).

```bash
npm install
npm run demo
```

O terminal mostra os endereços e as contas de teste:

| Onde | Endereço |
| --- | --- |
| No computador | http://localhost:3000 |
| No celular (mesmo Wi-Fi) | http://IP-DO-COMPUTADOR:3000 (aparece no terminal) |
| Painel do operador | http://localhost:3000/painel |

| Conta | E-mail | Senha |
| --- | --- | --- |
| Cliente | cliente@demo.test | demo1234 |
| Operador (admin) | operador@demo.test | demo1234 |

- **Pagamentos simulados.** O Pix gera um QR code de mentira (nenhum banco aceita) e a
  tela tem o botão "Simular Pix aprovado". No cartão, nada é cobrado e o número não sai
  do celular; um cartão terminado em **0002** simula recusa.
- **Portão simulado.** Leva 4 s para abrir ou fechar e fecha sozinho 10 s depois de abrir,
  como a central faz com a fotocélula.
- Os dados ficam em `backend/.demo/`. Para começar do zero: `npm run demo -- --zerar`.
- Outras opções: `npm run demo -- --porta 3001` e `npm run demo -- --vagas 40`.
- No Windows, aceite o aviso do Firewall na primeira vez (rede privada) para o celular
  conseguir abrir o app.

### Roteiro da apresentação

Deixe o painel aberto no computador e o app no celular.

1. **Celular, login** com a conta de cliente (ou crie uma conta na hora).
2. **Início:** situação do portão, vagas livres e a tabela de preços da placa.
3. **Entrar no estacionamento:** o portão abre; no painel, a sessão aparece em
   "No pátio agora" e as vagas livres caem.
4. **Sessão:** o cronômetro corre e o valor sobe a cada meia hora iniciada.
5. **Sair e pagar → Pix:** QR code, copia e cola e prazo do Pix. Toque em
   "Simular Pix aprovado".
6. **Pagamento aprovado:** 15 minutos para sair. "Abrir portão para sair" encerra a sessão.
7. **Painel:** log de comandos com os três horários (pedido, execução e movimento),
   exportação para Excel, pagamentos do dia, usuários e a tarifa com simulação de
   preços (ex.: como ficaria com uma diária).
8. Repita com **cartão** para mostrar a recusa (final 0002) e a aprovação.

## Etapas

- [x] Estrutura do repositório, Docker Compose e CI
- [x] Backend base: cadastro, login, papéis, comandos do portão, log com três horários, ESP32 simulado
- [x] Sessões e tarifa (R$ 8 por meia hora iniciada; diária a definir)
- [x] App do cliente (PWA) e painel do operador
- [x] Modo demonstração com pagamentos simulados
- [ ] Pix e cartão de verdade (Mercado Pago)
- [ ] Firmware, servidor e instalação no portão
- [ ] Piloto

## Desenvolvimento

```bash
npm install
npm test             # testes do backend e do app
npm run typecheck
```

Para mexer no código com recarga automática, use o Docker (Postgres e Mosquitto) e
dois terminais. O passo a passo está em [`backend/README.md`](backend/README.md)
e [`app/README.md`](app/README.md).
