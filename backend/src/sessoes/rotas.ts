import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/db.js';
import { ErroHttp, validar } from '../erros.js';
import { comandoPublico } from '../portao/servico-comandos.js';
import { pagamentoPublico, type ServicoSessoes } from './servico-sessoes.js';
import { tarifaPublica, tarifaVigente } from './tarifa.js';

const Id = z.object({ id: z.uuid('id inválido') });

const NovoPagamento = z.discriminatedUnion('metodo', [
  z.object({ metodo: z.literal('PIX') }),
  z.object({
    metodo: z.literal('CARTAO'),
    // Só o token do formulário do provedor e os 4 últimos dígitos: o número nunca chega aqui.
    cartao: z.object({ token: z.string().min(6).max(200), final: z.string().regex(/^\d{4}$/) }),
  }),
]);

const Encerramento = z.object({ motivo: z.string().trim().min(3, 'diga o motivo').max(200) });

const NovaTarifa = z.object({
  fracaoMin: z.number().int().min(1).max(1440),
  valorFracaoCentavos: z.number().int().min(0).max(1_000_000),
  toleranciaMin: z.number().int().min(0).max(120),
  teto24hCentavos: z.number().int().min(1).max(10_000_000).nullable(),
  janelaSaidaMin: z.number().int().min(1).max(120),
});

const Escopo = z.object({ escopo: z.enum(['abertas', 'recentes']).default('abertas') });

export async function rotasSessoes(app: FastifyInstance, deps: { db: Db; sessoes: ServicoSessoes }): Promise<void> {
  const { db, sessoes } = deps;
  const logado = { preHandler: [app.autenticar] };
  const equipe = { preHandler: [app.autenticar, app.exigirPapel('operador', 'admin')] };
  const soAdmin = { preHandler: [app.autenticar, app.exigirPapel('admin')] };

  app.get('/tarifa', async () => ({ tarifa: tarifaPublica(await tarifaVigente(db)) }));

  app.post('/sessoes/entrada', logado, async (req, reply) => {
    const { sessao, comando } = await sessoes.entrar(req.usuario!);
    if (comando.status !== 'EXECUTADO') {
      return reply.code(504).send({
        erro: 'O portão não abriu. Tente de novo ou fale com o estacionamento.',
        sessao: await sessoes.publica(sessao),
        comando: comandoPublico(comando),
      });
    }
    return reply.code(201).send({ sessao: await sessoes.publica(sessao), comando: comandoPublico(comando) });
  });

  app.get('/sessoes/atual', logado, async (req) => {
    const s = await sessoes.abertaDoUsuario(req.usuario!.id);
    return { sessao: s ? await sessoes.publica(s) : null, vagas: await sessoes.vagas() };
  });

  app.post('/sessoes/:id/saida', logado, async (req) => {
    const { id } = validar(Id, req.params);
    return { sessao: await sessoes.publica(await sessoes.sair(id, req.usuario!)) };
  });

  app.post('/sessoes/:id/continuar', logado, async (req) => {
    const { id } = validar(Id, req.params);
    return { sessao: await sessoes.publica(await sessoes.continuar(id, req.usuario!)) };
  });

  app.post('/sessoes/:id/pagamentos', logado, async (req, reply) => {
    const { id } = validar(Id, req.params);
    const dados = validar(NovoPagamento, req.body);
    const pagamento = await sessoes.criarPagamento(id, req.usuario!, dados);
    const sessao = await sessoes.publica((await sessoes.buscar(id))!);
    if (pagamento.status === 'RECUSADO') {
      return reply.code(402).send({ erro: pagamento.erro ?? 'Pagamento recusado', pagamento: pagamentoPublico(pagamento), sessao });
    }
    return reply.code(201).send({ pagamento: pagamentoPublico(pagamento), sessao });
  });

  app.get('/pagamentos/:id', logado, async (req) => {
    const { id } = validar(Id, req.params);
    const pagamento = await sessoes.pagamentoDoUsuario(id, req.usuario!);
    const s = await sessoes.buscar(pagamento.sessao_id);
    return { pagamento: pagamentoPublico(pagamento), sessao: s ? await sessoes.publica(s) : null };
  });

  app.post('/pagamentos/:id/simular-aprovacao', logado, async (req) => {
    const { id } = validar(Id, req.params);
    const pagamento = await sessoes.simularAprovacao(id, req.usuario!);
    const s = await sessoes.buscar(pagamento.sessao_id);
    return { pagamento: pagamentoPublico(pagamento), sessao: s ? await sessoes.publica(s) : null };
  });

  app.post('/sessoes/:id/abrir-saida', logado, async (req, reply) => {
    const { id } = validar(Id, req.params);
    const { sessao, comando } = await sessoes.abrirSaida(id, req.usuario!);
    const corpo = { sessao: await sessoes.publica(sessao), comando: comandoPublico(comando) };
    if (comando.status !== 'EXECUTADO') {
      return reply.code(504).send({ erro: 'O portão não abriu. Tente de novo ou fale com o estacionamento.', ...corpo });
    }
    return corpo;
  });

  app.get('/sessoes/minhas', logado, async (req) => ({ sessoes: await sessoes.historico(req.usuario!.id) }));

  // ---- Painel ----

  app.get('/admin/resumo', equipe, async () => ({ vagas: await sessoes.vagas(), ...(await sessoes.resumoDoDia()) }));

  app.get('/admin/sessoes', equipe, async (req) => {
    const { escopo } = validar(Escopo, req.query);
    const linhas = await sessoes.listar(escopo);
    return { sessoes: await Promise.all(linhas.map((s) => sessoes.publica(s))) };
  });

  app.post('/admin/sessoes/:id/encerrar', equipe, async (req) => {
    const { id } = validar(Id, req.params);
    const { motivo } = validar(Encerramento, req.body);
    return { sessao: await sessoes.publica(await sessoes.encerrarManual(id, motivo)) };
  });

  app.get('/admin/pagamentos', equipe, async () => ({
    pagamentos: (await sessoes.listarPagamentos()).map(pagamentoPublico),
  }));

  app.put('/admin/tarifa', soAdmin, async (req) => {
    const t = validar(NovaTarifa, req.body);
    if (t.teto24hCentavos !== null && t.teto24hCentavos < t.valorFracaoCentavos) {
      throw new ErroHttp(400, 'A diária não pode ser menor que o valor de uma fração');
    }
    await db.query(
      `INSERT INTO tarifas (fracao_min, valor_fracao_centavos, tolerancia_min, teto_24h_centavos, janela_saida_min, criada_por)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [t.fracaoMin, t.valorFracaoCentavos, t.toleranciaMin, t.teto24hCentavos, t.janelaSaidaMin, req.usuario!.id],
    );
    return { tarifa: tarifaPublica(await tarifaVigente(db)) };
  });
}
