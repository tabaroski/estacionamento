import type { Config } from '../config.js';
import type { Db } from '../db/db.js';
import { ErroHttp } from '../erros.js';
import type { ProvedorPagamento } from '../pagamentos/provedor.js';
import type { LinhaComando, ServicoComandos } from '../portao/servico-comandos.js';
import type { Relogio } from '../util/limitadores.js';
import type { Usuario } from '../usuarios/usuarios.js';
import {
  calcularValor,
  fracoesCobradas,
  msAteProximaFracao,
  tarifaPorId,
  tarifaPublica,
  tarifaVigente,
  type Tarifa,
} from './tarifa.js';

export type StatusSessao = 'ATIVA' | 'AGUARDANDO_PAGAMENTO' | 'PAGA' | 'ENCERRADA' | 'CANCELADA';
export const ABERTAS: StatusSessao[] = ['ATIVA', 'AGUARDANDO_PAGAMENTO', 'PAGA'];
const SQL_ABERTAS = `('ATIVA', 'AGUARDANDO_PAGAMENTO', 'PAGA')`;

export interface LinhaSessao {
  id: string;
  usuario_id: string;
  portao_id: string;
  tarifa_id: string;
  status: StatusSessao;
  entrada_em: Date;
  saida_solicitada_em: Date | null;
  valor_centavos: number;
  valor_pago_centavos: number;
  pago_em: Date | null;
  liberada_ate: Date | null;
  saida_em: Date | null;
  encerramento: string | null;
  observacao: string | null;
  usuario_nome?: string;
  usuario_email?: string;
}

export interface LinhaPagamento {
  id: string;
  sessao_id: string;
  provedor: string;
  provedor_ref: string | null;
  metodo: 'PIX' | 'CARTAO';
  valor_centavos: number;
  status: 'PENDENTE' | 'APROVADO' | 'RECUSADO' | 'EXPIRADO' | 'CANCELADO';
  pix_copia_cola: string | null;
  expira_em: Date | null;
  cartao_final: string | null;
  erro: string | null;
  criado_em: Date;
  usuario_nome?: string;
  usuario_email?: string;
}

const SELECT_SESSAO = `
  SELECT s.*, u.nome AS usuario_nome, u.email AS usuario_email
  FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id`;

const SELECT_PAGAMENTO = `
  SELECT p.*, u.nome AS usuario_nome, u.email AS usuario_email
  FROM pagamentos p JOIN sessoes s ON s.id = p.sessao_id JOIN usuarios u ON u.id = s.usuario_id`;

/** O valor fica congelado por este tempo depois de tocar em Sair; depois, recalcula. */
const CONGELAMENTO_MS = 15 * 60_000;

export function pagamentoPublico(p: LinhaPagamento) {
  return {
    id: p.id,
    sessaoId: p.sessao_id,
    metodo: p.metodo,
    valorCentavos: p.valor_centavos,
    status: p.status,
    pixCopiaCola: p.pix_copia_cola,
    expiraEm: p.expira_em?.toISOString() ?? null,
    cartaoFinal: p.cartao_final,
    erro: p.erro,
    criadoEm: p.criado_em.toISOString(),
    demonstracao: p.provedor === 'demo',
    usuario: p.usuario_email ? { nome: p.usuario_nome, email: p.usuario_email } : undefined,
  };
}

export class ServicoSessoes {
  constructor(
    private readonly deps: {
      db: Db;
      config: Config;
      relogio: Relogio;
      comandos: ServicoComandos;
      provedor: ProvedorPagamento;
    },
  ) {}

  get provedor(): ProvedorPagamento {
    return this.deps.provedor;
  }

  // ---- Consultas ----

  async vagas(): Promise<{ total: number; ocupadas: number; livres: number }> {
    const { db, config } = this.deps;
    const [p] = await db.query<{ capacidade_vagas: number | null }>(
      'SELECT capacidade_vagas FROM portoes WHERE id = $1',
      [config.portao.id],
    );
    const [c] = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sessoes WHERE portao_id = $1 AND status IN ${SQL_ABERTAS}`,
      [config.portao.id],
    );
    const total = p?.capacidade_vagas ?? config.portao.vagas;
    const ocupadas = c?.n ?? 0;
    return { total, ocupadas, livres: Math.max(0, total - ocupadas) };
  }

  async temSessaoAberta(usuarioId: string): Promise<boolean> {
    return (await this.abertaDoUsuario(usuarioId)) !== null;
  }

  async abertaDoUsuario(usuarioId: string): Promise<LinhaSessao | null> {
    const [s] = await this.deps.db.query<LinhaSessao>(
      `${SELECT_SESSAO} WHERE s.usuario_id = $1 AND s.status IN ${SQL_ABERTAS}`,
      [usuarioId],
    );
    return s ? this.normalizar(s) : null;
  }

  async buscar(id: string): Promise<LinhaSessao | null> {
    const [s] = await this.deps.db.query<LinhaSessao>(`${SELECT_SESSAO} WHERE s.id = $1`, [id]);
    return s ? this.normalizar(s) : null;
  }

  /** Sessão do próprio usuário; de outro, responde como se não existisse. */
  private async daSessao(id: string, usuario: Usuario): Promise<LinhaSessao> {
    const s = await this.buscar(id);
    if (!s || s.usuario_id !== usuario.id) throw new ErroHttp(404, 'Sessão não encontrada');
    return s;
  }

  /** Pagou e não saiu dentro da janela: volta a ATIVA e, na próxima saída, cobra só a diferença. */
  private async normalizar(s: LinhaSessao): Promise<LinhaSessao> {
    if (s.status === 'PAGA' && s.liberada_ate && s.liberada_ate.getTime() < this.deps.relogio()) {
      await this.deps.db.query(
        `UPDATE sessoes SET status = 'ATIVA', saida_solicitada_em = NULL, liberada_ate = NULL
         WHERE id = $1 AND status = 'PAGA'`,
        [s.id],
      );
      return { ...s, status: 'ATIVA', saida_solicitada_em: null, liberada_ate: null };
    }
    return s;
  }

  /** Visão da sessão para o app, com tempo e valores calculados agora. */
  async publica(s: LinhaSessao) {
    const tarifa = await tarifaPorId(this.deps.db, s.tarifa_id);
    const agora = this.deps.relogio();
    const fim =
      s.saida_em?.getTime() ?? (s.status === 'ATIVA' ? agora : (s.saida_solicitada_em?.getTime() ?? agora));
    const tempoMs = Math.max(0, fim - s.entrada_em.getTime());
    const valorAtual = s.status === 'ATIVA' ? calcularValor(tempoMs, tarifa) : s.valor_centavos;
    const [pendente] = await this.deps.db.query<LinhaPagamento>(
      `SELECT * FROM pagamentos WHERE sessao_id = $1 AND status = 'PENDENTE' ORDER BY criado_em DESC LIMIT 1`,
      [s.id],
    );
    const [aprovado] = await this.deps.db.query<LinhaPagamento>(
      `SELECT * FROM pagamentos WHERE sessao_id = $1 AND status = 'APROVADO' ORDER BY atualizado_em DESC LIMIT 1`,
      [s.id],
    );
    return {
      id: s.id,
      status: s.status,
      entradaEm: s.entrada_em.toISOString(),
      saidaSolicitadaEm: s.saida_solicitada_em?.toISOString() ?? null,
      pagoEm: s.pago_em?.toISOString() ?? null,
      liberadaAte: s.liberada_ate?.toISOString() ?? null,
      saidaEm: s.saida_em?.toISOString() ?? null,
      tempoMs,
      fracoes: fracoesCobradas(tempoMs, tarifa),
      valorAtualCentavos: valorAtual,
      valorPagoCentavos: s.valor_pago_centavos,
      valorDevidoCentavos: Math.max(0, valorAtual - s.valor_pago_centavos),
      proximaFracaoEm: s.status === 'ATIVA' ? new Date(agora + msAteProximaFracao(tempoMs, tarifa)).toISOString() : null,
      encerramento: s.encerramento,
      observacao: s.observacao,
      usuario: s.usuario_email ? { nome: s.usuario_nome, email: s.usuario_email } : undefined,
      pagamentoPendente: pendente ? pagamentoPublico(pendente) : null,
      pagamentoAprovado: aprovado ? pagamentoPublico(aprovado) : null,
      tarifa: tarifaPublica(tarifa),
    };
  }

  // ---- Fluxo do cliente ----

  /** Abre o portão e começa a contar o tempo. Se o portão não abrir, a sessão é cancelada. */
  async entrar(usuario: Usuario): Promise<{ sessao: LinhaSessao; comando: LinhaComando }> {
    const { db, config, relogio, comandos } = this.deps;
    if (await this.abertaDoUsuario(usuario.id)) throw new ErroHttp(409, 'Você já tem uma sessão aberta');
    const vagas = await this.vagas();
    if (vagas.livres <= 0) throw new ErroHttp(409, 'Estacionamento lotado no momento');
    const tarifa = await tarifaVigente(db);

    let id: string;
    try {
      const [s] = await db.query<{ id: string }>(
        `INSERT INTO sessoes (usuario_id, portao_id, tarifa_id, status, entrada_em)
         VALUES ($1, $2, $3, 'ATIVA', $4) RETURNING id`,
        [usuario.id, config.portao.id, tarifa.id, new Date(relogio())],
      );
      id = s!.id;
    } catch (erro) {
      if ((erro as { code?: string }).code === '23505') throw new ErroHttp(409, 'Você já tem uma sessão aberta');
      throw erro;
    }

    const comando = await comandos.enviar({ usuario, acao: 'ABRIR', motivo: 'ENTRADA', origem: 'APP', sessaoId: id });
    if (comando.status === 'EXECUTADO') {
      // O tempo conta a partir da abertura do portão.
      await db.query('UPDATE sessoes SET entrada_em = $2 WHERE id = $1', [id, comando.executado_em]);
    } else {
      await db.query(
        `UPDATE sessoes SET status = 'CANCELADA', encerramento = 'PORTAO_NAO_ABRIU', observacao = $2, saida_em = $3
         WHERE id = $1`,
        [id, comando.erro ?? comando.status, new Date(relogio())],
      );
    }
    return { sessao: (await this.buscar(id))!, comando };
  }

  /** Fecha a conta: calcula o valor até agora e espera o pagamento. */
  async sair(id: string, usuario: Usuario): Promise<LinhaSessao> {
    const { db, relogio } = this.deps;
    const s = await this.daSessao(id, usuario);
    if (s.status === 'AGUARDANDO_PAGAMENTO' || s.status === 'PAGA') return s;
    if (s.status !== 'ATIVA') throw new ErroHttp(409, 'Esta sessão já foi encerrada');

    const tarifa = await tarifaPorId(db, s.tarifa_id);
    const agora = relogio();
    const total = calcularValor(agora - s.entrada_em.getTime(), tarifa);
    if (total - s.valor_pago_centavos <= 0) {
      // Dentro da tolerância (ou já pago): sai sem pagar.
      await db.query(
        `UPDATE sessoes SET status = 'PAGA', saida_solicitada_em = $2, valor_centavos = $3,
           liberada_ate = $4, pago_em = COALESCE(pago_em, $2)
         WHERE id = $1`,
        [id, new Date(agora), total, new Date(agora + tarifa.janela_saida_min * 60_000)],
      );
    } else {
      await db.query(
        `UPDATE sessoes SET status = 'AGUARDANDO_PAGAMENTO', saida_solicitada_em = $2, valor_centavos = $3
         WHERE id = $1`,
        [id, new Date(agora), total],
      );
    }
    return (await this.buscar(id))!;
  }

  /** Desistiu de sair agora: volta a contar o tempo e cancela o pagamento pendente. */
  async continuar(id: string, usuario: Usuario): Promise<LinhaSessao> {
    const { db } = this.deps;
    const s = await this.daSessao(id, usuario);
    if (s.status === 'ATIVA') return s;
    if (s.status !== 'AGUARDANDO_PAGAMENTO') throw new ErroHttp(409, 'Esta sessão não está esperando pagamento');
    await db.query(
      `UPDATE pagamentos SET status = 'CANCELADO', atualizado_em = now() WHERE sessao_id = $1 AND status = 'PENDENTE'`,
      [id],
    );
    await db.query(`UPDATE sessoes SET status = 'ATIVA', saida_solicitada_em = NULL WHERE id = $1`, [id]);
    return (await this.buscar(id))!;
  }

  async criarPagamento(
    id: string,
    usuario: Usuario,
    dados: { metodo: 'PIX' | 'CARTAO'; cartao?: { token: string; final: string } },
  ): Promise<LinhaPagamento> {
    const { db, relogio, provedor } = this.deps;
    let s = await this.daSessao(id, usuario);
    if (s.status === 'PAGA') throw new ErroHttp(409, 'Esta sessão já está paga');
    if (s.status !== 'AGUARDANDO_PAGAMENTO') throw new ErroHttp(409, 'Toque em Sair antes de pagar');
    if (dados.metodo === 'CARTAO' && !dados.cartao) throw new ErroHttp(400, 'Dados do cartão ausentes');

    const agora = relogio();
    if (agora - s.saida_solicitada_em!.getTime() > CONGELAMENTO_MS) {
      const tarifa = await tarifaPorId(db, s.tarifa_id);
      const total = calcularValor(agora - s.entrada_em.getTime(), tarifa);
      await db.query('UPDATE sessoes SET saida_solicitada_em = $2, valor_centavos = $3 WHERE id = $1', [
        id,
        new Date(agora),
        total,
      ]);
      s = (await this.buscar(id))!;
    }
    const valor = s.valor_centavos - s.valor_pago_centavos;

    // Um pagamento pendente por vez: o anterior é cancelado.
    await db.query(
      `UPDATE pagamentos SET status = 'CANCELADO', atualizado_em = now() WHERE sessao_id = $1 AND status = 'PENDENTE'`,
      [id],
    );
    const [novo] = await db.query<{ id: string }>(
      `INSERT INTO pagamentos (sessao_id, provedor, metodo, valor_centavos, status, cartao_final)
       VALUES ($1, $2, $3, $4, 'PENDENTE', $5) RETURNING id`,
      [id, provedor.nome, dados.metodo, valor, dados.cartao?.final ?? null],
    );
    const pagamentoId = novo!.id;
    const pagador = { nome: usuario.nome, email: usuario.email, cpf: usuario.cpf };
    const descricao = 'Estacionamento AV';
    const r =
      dados.metodo === 'PIX'
        ? await provedor.criarPix({ pagamentoId, valorCentavos: valor, descricao, pagador })
        : await provedor.cobrarCartao({ pagamentoId, valorCentavos: valor, descricao, pagador, cartao: dados.cartao! });

    // Aprovado passa pela confirmação (que credita a sessão); o resto grava o status.
    await db.query(
      `UPDATE pagamentos SET provedor_ref = $2, status = $3, pix_copia_cola = $4, expira_em = $5, erro = $6,
         atualizado_em = now()
       WHERE id = $1`,
      [
        pagamentoId,
        r.provedorRef,
        r.status === 'APROVADO' ? 'PENDENTE' : r.status,
        r.pixCopiaCola ?? null,
        r.expiraEm ?? null,
        r.erro ?? null,
      ],
    );
    if (r.status === 'APROVADO') await this.confirmar(pagamentoId);
    return (await this.pagamentoPorId(pagamentoId))!;
  }

  /** Marca o pagamento como aprovado e libera a saída. Idempotente. */
  async confirmar(pagamentoId: string): Promise<boolean> {
    const { db, relogio } = this.deps;
    return db.transacao(async (tx) => {
      const [p] = await tx.query<{ sessao_id: string; valor_centavos: number }>(
        `UPDATE pagamentos SET status = 'APROVADO', atualizado_em = now()
         WHERE id = $1 AND status = 'PENDENTE' RETURNING sessao_id, valor_centavos`,
        [pagamentoId],
      );
      if (!p) return false;
      const [s] = await tx.query<{ tarifa_id: string }>('SELECT tarifa_id FROM sessoes WHERE id = $1', [p.sessao_id]);
      const tarifa: Tarifa = await tarifaPorId(tx, s!.tarifa_id);
      const agora = relogio();
      await tx.query(
        `UPDATE sessoes SET valor_pago_centavos = valor_pago_centavos + $2, pago_em = $3, status = 'PAGA',
           liberada_ate = $4
         WHERE id = $1 AND status = 'AGUARDANDO_PAGAMENTO'`,
        [p.sessao_id, p.valor_centavos, new Date(agora), new Date(agora + tarifa.janela_saida_min * 60_000)],
      );
      return true;
    });
  }

  async pagamentoPorId(id: string): Promise<LinhaPagamento | null> {
    const { db, relogio } = this.deps;
    const [p] = await db.query<LinhaPagamento>(`${SELECT_PAGAMENTO} WHERE p.id = $1`, [id]);
    if (!p) return null;
    if (p.status === 'PENDENTE' && p.expira_em && p.expira_em.getTime() < relogio()) {
      await db.query(`UPDATE pagamentos SET status = 'EXPIRADO', atualizado_em = now() WHERE id = $1`, [id]);
      return { ...p, status: 'EXPIRADO' };
    }
    return p;
  }

  /** Pagamento visível para o dono da sessão, ou para operador e admin. */
  async pagamentoDoUsuario(id: string, usuario: Usuario): Promise<LinhaPagamento> {
    const p = await this.pagamentoPorId(id);
    if (!p) throw new ErroHttp(404, 'Pagamento não encontrado');
    if (usuario.papel === 'cliente') {
      const s = await this.buscar(p.sessao_id);
      if (!s || s.usuario_id !== usuario.id) throw new ErroHttp(404, 'Pagamento não encontrado');
    }
    return p;
  }

  /** Demonstração: aprova um Pix como se o banco tivesse confirmado. */
  async simularAprovacao(id: string, usuario: Usuario): Promise<LinhaPagamento> {
    if (!this.deps.provedor.simulaAprovacao) throw new ErroHttp(404, 'Não disponível');
    const p = await this.pagamentoDoUsuario(id, usuario);
    if (p.status === 'EXPIRADO') throw new ErroHttp(409, 'Este Pix expirou. Gere outro.');
    if (p.status === 'PENDENTE') await this.confirmar(id);
    return (await this.pagamentoPorId(id))!;
  }

  /** Abre o portão para sair, dentro da janela depois do pagamento. */
  async abrirSaida(id: string, usuario: Usuario): Promise<{ sessao: LinhaSessao; comando: LinhaComando }> {
    const { db } = this.deps;
    const s = await this.daSessao(id, usuario);
    if (s.status !== 'PAGA') {
      throw new ErroHttp(
        409,
        s.status === 'ATIVA' && s.valor_pago_centavos > 0
          ? 'O prazo para sair acabou. Toque em Sair para pagar só a diferença.'
          : 'Pague antes de sair',
      );
    }
    const comando = await this.deps.comandos.enviar({
      usuario,
      acao: 'ABRIR',
      motivo: 'SAIDA',
      origem: 'APP',
      sessaoId: id,
    });
    if (comando.status === 'EXECUTADO') {
      await db.query(
        `UPDATE sessoes SET status = 'ENCERRADA', saida_em = $2, encerramento = 'SAIDA_APP' WHERE id = $1`,
        [id, comando.executado_em],
      );
    }
    return { sessao: (await this.buscar(id))!, comando };
  }

  async historico(usuarioId: string) {
    const linhas = await this.deps.db.query<
      LinhaSessao & { metodos: string | null }
    >(
      `${SELECT_SESSAO.replace('SELECT s.*', `SELECT s.*, (SELECT string_agg(DISTINCT p.metodo, ',') FROM pagamentos p
          WHERE p.sessao_id = s.id AND p.status = 'APROVADO') AS metodos`)}
       WHERE s.usuario_id = $1 AND s.status = 'ENCERRADA'
       ORDER BY s.entrada_em DESC LIMIT 50`,
      [usuarioId],
    );
    return linhas.map((s) => ({
      id: s.id,
      entradaEm: s.entrada_em.toISOString(),
      saidaEm: s.saida_em?.toISOString() ?? null,
      tempoMs: (s.saida_em?.getTime() ?? s.entrada_em.getTime()) - s.entrada_em.getTime(),
      valorPagoCentavos: s.valor_pago_centavos,
      metodos: s.metodos ? s.metodos.split(',') : [],
      encerramento: s.encerramento,
    }));
  }

  // ---- Operador ----

  async listar(escopo: 'abertas' | 'recentes'): Promise<LinhaSessao[]> {
    return this.deps.db.query<LinhaSessao>(
      escopo === 'abertas'
        ? `${SELECT_SESSAO} WHERE s.status IN ${SQL_ABERTAS} ORDER BY s.entrada_em DESC`
        : `${SELECT_SESSAO} ORDER BY s.entrada_em DESC LIMIT 100`,
    );
  }

  async listarPagamentos(limite = 100): Promise<LinhaPagamento[]> {
    return this.deps.db.query<LinhaPagamento>(`${SELECT_PAGAMENTO} ORDER BY p.criado_em DESC LIMIT $1`, [limite]);
  }

  /** Encerramento manual (ex.: o cliente saiu pelo controle remoto). */
  async encerrarManual(id: string, motivo: string): Promise<LinhaSessao> {
    const s = await this.buscar(id);
    if (!s) throw new ErroHttp(404, 'Sessão não encontrada');
    if (!ABERTAS.includes(s.status)) throw new ErroHttp(409, 'Esta sessão já está encerrada');
    await this.deps.db.query(
      `UPDATE sessoes SET status = 'ENCERRADA', encerramento = 'MANUAL', observacao = $2, saida_em = $3 WHERE id = $1`,
      [id, motivo, new Date(this.deps.relogio())],
    );
    return (await this.buscar(id))!;
  }

  async resumoDoDia() {
    const { db } = this.deps;
    // "Hoje" no horário de Brasília.
    const [r] = await db.query<{ entradas: number; recebido: number; pagamentos: number }>(
      `SELECT
         (SELECT count(*)::int FROM sessoes
            WHERE status <> 'CANCELADA'
              AND (entrada_em AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date) AS entradas,
         (SELECT COALESCE(sum(valor_centavos), 0)::int FROM pagamentos
            WHERE status = 'APROVADO'
              AND (atualizado_em AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date) AS recebido,
         (SELECT count(*)::int FROM pagamentos
            WHERE status = 'APROVADO'
              AND (atualizado_em AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date) AS pagamentos`,
    );
    return { entradasHoje: r!.entradas, recebidoHojeCentavos: r!.recebido, pagamentosHoje: r!.pagamentos };
  }
}
