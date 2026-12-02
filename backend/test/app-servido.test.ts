import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.js';
import type { Db } from '../src/db/db.js';
import { configDeTeste } from './ajudantes.js';
import { criarDbMemoria } from './db-memoria.js';

/** O modo demonstração serve o app compilado no mesmo endereço da API. */
describe('app servido pela API', () => {
  let pasta: string;
  let db: Db;
  let app: FastifyInstance;

  beforeAll(async () => {
    pasta = await mkdtemp(join(tmpdir(), 'app-'));
    await writeFile(join(pasta, 'index.html'), '<!doctype html><title>app de teste</title>');
    await writeFile(join(pasta, 'manifest.webmanifest'), '{"name":"AV"}');
    db = await criarDbMemoria();
    ({ app } = await criarApp({
      config: configDeTeste('mqtt://127.0.0.1:1', { pastaApp: pasta, modoDemo: true }),
      db,
    }));
  });

  afterAll(async () => {
    await app.close();
    await db.fechar();
    await rm(pasta, { recursive: true, force: true });
  });

  it('a API fica em /api e informa a hora do servidor', async () => {
    const antes = Date.now();
    const r = await app.inject({ method: 'GET', url: '/api/saude' });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ ok: true, pagamentos: 'demo', demo: true });
    const agora = Number(r.headers['x-agora']);
    expect(agora).toBeGreaterThanOrEqual(antes);
    expect(agora).toBeLessThanOrEqual(Date.now());
  });

  it('serve o app na raiz e nas rotas do app', async () => {
    for (const url of ['/', '/sessao', '/painel/comandos', '/pix/abc']) {
      const r = await app.inject({ method: 'GET', url });
      expect(r.statusCode, url).toBe(200);
      expect(r.body).toContain('app de teste');
    }
    const manifesto = await app.inject({ method: 'GET', url: '/manifest.webmanifest' });
    expect(manifesto.statusCode).toBe(200);
  });

  it('rota de API que não existe continua sendo 404 em JSON', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/nao-existe' });
    expect(r.statusCode).toBe(404);
    expect(r.json()).toEqual({ erro: 'Rota não encontrada' });
    const post = await app.inject({ method: 'POST', url: '/qualquer' });
    expect(post.statusCode).toBe(404);
  });
});
