import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import type { Config } from './config.js';
import type { Db } from './db/db.js';
import { ErroHttp } from './erros.js';
import { registrarAutenticacao } from './auth/autenticacao.js';
import { rotasAutenticacao } from './auth/rotas.js';
import { criarProvedorDemo, type ProvedorPagamento } from './pagamentos/provedor.js';
import { rotasPortao } from './portao/rotas.js';
import { ServicoComandos } from './portao/servico-comandos.js';
import { rotasSessoes } from './sessoes/rotas.js';
import { ServicoSessoes } from './sessoes/servico-sessoes.js';
import { rotasAdminUsuarios } from './usuarios/rotas-admin.js';
import type { Relogio } from './util/limitadores.js';

export interface OpcoesApp {
  config: Config;
  db: Db;
  relogio?: Relogio;
  /** true = logs no console (servidor); um nível = só a partir dele; false = silencioso (testes). */
  logger?: boolean | 'warn' | 'error';
  provedor?: ProvedorPagamento;
}

/**
 * Monta a API (em /api) sem abrir porta e sem conectar no MQTT: quem chama decide.
 * Assim os testes usam a mesma app com banco e broker em memória.
 * Se config.pastaApp apontar para o app compilado, ele é servido na raiz.
 */
export async function criarApp(
  opcoes: OpcoesApp,
): Promise<{ app: FastifyInstance; servico: ServicoComandos; sessoes: ServicoSessoes }> {
  const { config, db } = opcoes;
  const relogio = opcoes.relogio ?? Date.now;

  const app = Fastify({
    logger: opcoes.logger
      ? {
          level: typeof opcoes.logger === 'string' ? opcoes.logger : 'info',
          redact: ['req.headers.authorization', 'req.body.senha', 'req.body.renovacao'],
        }
      : false,
    trustProxy: true,
  });

  await app.register(cors, { origin: config.corsOrigens });

  // Hora do servidor em milissegundos: o app acerta cronômetro e contagens mesmo com o relógio do celular errado.
  app.addHook('onSend', async (_req, reply) => {
    reply.header('x-agora', String(relogio()));
  });

  app.setErrorHandler((erro, req, reply) => {
    if (erro instanceof ErroHttp) {
      return reply
        .code(erro.status)
        .send(erro.detalhes ? { erro: erro.message, detalhes: erro.detalhes } : { erro: erro.message });
    }
    const status = (erro as { statusCode?: number }).statusCode;
    if (status && status < 500) {
      return reply.code(status).send({ erro: (erro as Error).message });
    }
    req.log.error(erro);
    return reply.code(500).send({ erro: 'Erro interno. Tente de novo em instantes.' });
  });

  let sessoes: ServicoSessoes | null = null;
  const servico = new ServicoComandos({
    db,
    config,
    relogio,
    log: app.log,
    temSessaoAtiva: (usuarioId) => sessoes!.temSessaoAberta(usuarioId),
  });
  sessoes = new ServicoSessoes({
    db,
    config,
    relogio,
    comandos: servico,
    provedor: opcoes.provedor ?? criarProvedorDemo(relogio),
  });
  const servicoSessoes = sessoes;

  await registrarAutenticacao(app, db, config);

  await app.register(
    async (api) => {
      await rotasAutenticacao(api, { db, config, relogio });
      await rotasAdminUsuarios(api, { db });
      await rotasPortao(api, { db, config, servico, relogio, vagas: () => servicoSessoes.vagas() });
      await rotasSessoes(api, { db, sessoes: servicoSessoes });
      api.get('/saude', async () => {
        await db.query('SELECT 1');
        return {
          ok: true,
          mqtt: servico.ponteConectada(),
          pagamentos: servicoSessoes.provedor.nome,
          demo: Boolean(config.modoDemo),
        };
      });
    },
    { prefix: '/api' },
  );

  // App compilado (PWA) no mesmo endereço da API.
  const pastaApp = config.pastaApp ? resolve(config.pastaApp) : null;
  if (pastaApp && existsSync(resolve(pastaApp, 'index.html'))) {
    await app.register(fastifyStatic, { root: pastaApp, wildcard: false });
    app.setNotFoundHandler((req, reply) => {
      // Rotas do app (ex.: /sessao, /painel) abrem o index.html; o app decide a tela.
      if (req.method === 'GET' && !req.url.startsWith('/api/')) return reply.sendFile('index.html');
      return reply.code(404).send({ erro: 'Rota não encontrada' });
    });
  }

  return { app, servico, sessoes: servicoSessoes };
}
