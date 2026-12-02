import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { calcularValor, fracoesCobradas, msAteProximaFracao, type Tarifa } from '../src/sessoes/tarifa.js';
import { autorizacao, montarAmbiente, type Ambiente } from './ajudantes.js';

const MIN = 60_000;
const placa: Tarifa = {
  id: 't',
  fracao_min: 30,
  valor_fracao_centavos: 800,
  tolerancia_min: 0,
  teto_24h_centavos: null,
  janela_saida_min: 15,
  vigente_desde: new Date(0),
};

describe('tarifa: R$ 8 por meia hora iniciada', () => {
  it('segue a tabela da placa', () => {
    expect(calcularValor(1 * MIN, placa)).toBe(800); // meia hora
    expect(calcularValor(30 * MIN, placa)).toBe(800);
    expect(calcularValor(30 * MIN + 1000, placa)).toBe(1600); // passou 1 s: 1 hora
    expect(calcularValor(60 * MIN, placa)).toBe(1600);
    expect(calcularValor(61 * MIN, placa)).toBe(2400); // excedente
    expect(calcularValor(70 * MIN, placa)).toBe(2400); // 1 h 10 min = 3 meias horas
  });

  it('não cobra dentro da tolerância', () => {
    const t = { ...placa, tolerancia_min: 10 };
    expect(calcularValor(9 * MIN, t)).toBe(0);
    expect(calcularValor(11 * MIN, t)).toBe(800);
    expect(fracoesCobradas(9 * MIN, t)).toBe(0);
  });

  it('aplica a diária a cada 24 h, quando definida', () => {
    const t = { ...placa, teto_24h_centavos: 4000 };
    expect(calcularValor(3 * 60 * MIN, t)).toBe(4000);
    expect(calcularValor(25 * 60 * MIN, t)).toBe(4000 + 1600);
  });

  it('sabe quando o valor sobe', () => {
    expect(msAteProximaFracao(10 * MIN, placa)).toBe(20 * MIN + 1);
    expect(fracoesCobradas(45 * MIN, placa)).toBe(2);
  });
});

const post = (amb: Ambiente, token: string, url: string, payload?: object) =>
  amb.app.inject({ method: 'POST', url, headers: autorizacao(token), payload: payload ?? {} });
const get = (amb: Ambiente, token: string, url: string) =>
  amb.app.inject({ method: 'GET', url, headers: autorizacao(token) });

describe('sessão completa: entrar, sair, pagar com Pix e abrir o portão', () => {
  let amb: Ambiente;
  let cliente: string;
  let sessaoId: string;

  beforeAll(async () => {
    amb = await montarAmbiente();
    cliente = (await amb.usuario('cliente')).token;
  });
  afterAll(async () => {
    await amb.fechar();
  });

  it('entrar abre o portão e ocupa uma vaga', async () => {
    const r = await post(amb, cliente, '/api/sessoes/entrada');
    expect(r.statusCode).toBe(201);
    const { sessao, comando } = r.json();
    expect(sessao.status).toBe('ATIVA');
    expect(comando).toMatchObject({ acao: 'ABRIR', motivo: 'ENTRADA', status: 'EXECUTADO' });
    sessaoId = sessao.id;

    const portao = (await get(amb, cliente, '/api/portao')).json();
    expect(portao.vagas).toEqual({ total: 30, ocupadas: 1, livres: 29 });

    const outra = await post(amb, cliente, '/api/sessoes/entrada');
    expect(outra.statusCode).toBe(409);
  });

  it('mostra o valor até agora', async () => {
    const { sessao } = (await get(amb, cliente, '/api/sessoes/atual')).json();
    expect(sessao).toMatchObject({ id: sessaoId, status: 'ATIVA', valorAtualCentavos: 800, fracoes: 1 });
    expect(Date.parse(sessao.proximaFracaoEm)).toBeGreaterThan(Date.now());
  });

  it('durante a sessão o cliente pode fechar o portão', async () => {
    const r = await post(amb, cliente, '/api/comandos', { acao: 'FECHAR' });
    expect(r.statusCode).toBe(200);
  });

  it('sair calcula o valor pelo tempo (1 h 10 min = R$ 24)', async () => {
    await amb.db.query(`UPDATE sessoes SET entrada_em = now() - interval '70 minutes' WHERE id = $1`, [sessaoId]);
    const r = await post(amb, cliente, `/api/sessoes/${sessaoId}/saida`);
    expect(r.statusCode).toBe(200);
    expect(r.json().sessao).toMatchObject({ status: 'AGUARDANDO_PAGAMENTO', valorDevidoCentavos: 2400, fracoes: 3 });
  });

  it('"ainda não vou sair" volta a contar o tempo e cancela o Pix pendente', async () => {
    const pix = (await post(amb, cliente, `/api/sessoes/${sessaoId}/pagamentos`, { metodo: 'PIX' })).json().pagamento;
    const r = await post(amb, cliente, `/api/sessoes/${sessaoId}/continuar`);
    expect(r.json().sessao).toMatchObject({ status: 'ATIVA', pagamentoPendente: null });
    expect((await get(amb, cliente, `/api/pagamentos/${pix.id}`)).json().pagamento.status).toBe('CANCELADO');
    await post(amb, cliente, `/api/sessoes/${sessaoId}/saida`);
  });

  it('Pix de demonstração: aprovação simulada libera a saída por 15 min', async () => {
    const criado = await post(amb, cliente, `/api/sessoes/${sessaoId}/pagamentos`, { metodo: 'PIX' });
    expect(criado.statusCode).toBe(201);
    const pix = criado.json().pagamento;
    expect(pix).toMatchObject({ metodo: 'PIX', status: 'PENDENTE', valorCentavos: 2400, demonstracao: true });
    expect(pix.pixCopiaCola).toMatch(/DEMO$/);

    const consulta = (await get(amb, cliente, `/api/pagamentos/${pix.id}`)).json();
    expect(consulta.pagamento.status).toBe('PENDENTE');

    const aprovado = (await post(amb, cliente, `/api/pagamentos/${pix.id}/simular-aprovacao`)).json();
    expect(aprovado.pagamento.status).toBe('APROVADO');
    expect(aprovado.sessao.status).toBe('PAGA');
    expect(aprovado.sessao.pagamentoAprovado).toMatchObject({ metodo: 'PIX', valorCentavos: 2400 });
    const janela = Date.parse(aprovado.sessao.liberadaAte) - Date.now();
    expect(janela).toBeGreaterThan(14 * MIN);
    expect(janela).toBeLessThanOrEqual(15 * MIN);
  });

  it('abrir para sair encerra a sessão e libera a vaga', async () => {
    const r = await post(amb, cliente, `/api/sessoes/${sessaoId}/abrir-saida`);
    expect(r.statusCode).toBe(200);
    expect(r.json().comando).toMatchObject({ motivo: 'SAIDA', status: 'EXECUTADO', sessaoId });
    expect(r.json().sessao).toMatchObject({ status: 'ENCERRADA', encerramento: 'SAIDA_APP', valorPagoCentavos: 2400 });

    const atual = (await get(amb, cliente, '/api/sessoes/atual')).json();
    expect(atual.sessao).toBeNull();
    expect(atual.vagas.livres).toBe(30);

    const historico = (await get(amb, cliente, '/api/sessoes/minhas')).json().sessoes;
    expect(historico).toHaveLength(1);
    expect(historico[0]).toMatchObject({ valorPagoCentavos: 2400, metodos: ['PIX'] });
  });

  it('o log de comandos liga entrada e saída à sessão', async () => {
    const admin = (await amb.usuario('admin')).token;
    const comandos = (await get(amb, admin, '/api/admin/comandos')).json().comandos;
    const daSessao = comandos.filter((c: { sessaoId: string }) => c.sessaoId === sessaoId);
    expect(daSessao.map((c: { motivo: string }) => c.motivo).sort()).toEqual(['ENTRADA', 'SAIDA']);
  });
});

describe('cartão, prazo de saída, encerramento manual e tarifa', () => {
  let amb: Ambiente;
  let admin: string;

  beforeAll(async () => {
    amb = await montarAmbiente();
    admin = (await amb.usuario('admin')).token;
  });
  afterAll(async () => {
    await amb.fechar();
  });

  async function entrarESair(token: string): Promise<string> {
    const id = (await post(amb, token, '/api/sessoes/entrada')).json().sessao.id as string;
    await post(amb, token, `/api/sessoes/${id}/saida`);
    return id;
  }

  it('cartão aprovado libera a saída na hora', async () => {
    const { token } = await amb.usuario('cliente');
    const id = await entrarESair(token);
    const r = await post(amb, token, `/api/sessoes/${id}/pagamentos`, {
      metodo: 'CARTAO',
      cartao: { token: 'tok-demo-123', final: '4242' },
    });
    expect(r.statusCode).toBe(201);
    expect(r.json().pagamento).toMatchObject({ status: 'APROVADO', cartaoFinal: '4242' });
    expect(r.json().sessao.status).toBe('PAGA');
  });

  it('cartão final 0002 é recusado e a sessão continua esperando pagamento', async () => {
    const { token } = await amb.usuario('cliente');
    const id = await entrarESair(token);
    const r = await post(amb, token, `/api/sessoes/${id}/pagamentos`, {
      metodo: 'CARTAO',
      cartao: { token: 'tok-demo-456', final: '0002' },
    });
    expect(r.statusCode).toBe(402);
    expect(r.json().pagamento.status).toBe('RECUSADO');
    expect(r.json().sessao.status).toBe('AGUARDANDO_PAGAMENTO');
  });

  it('não aceita o número do cartão: só token e 4 últimos dígitos', async () => {
    const { token } = await amb.usuario('cliente');
    const id = await entrarESair(token);
    const r = await post(amb, token, `/api/sessoes/${id}/pagamentos`, {
      metodo: 'CARTAO',
      cartao: { token: 'tok-demo-789', final: '4111111111111111' },
    });
    expect(r.statusCode).toBe(400);
  });

  it('passou o prazo de 15 min: volta a ATIVA e cobra só a diferença', async () => {
    const { token } = await amb.usuario('cliente');
    const id = await entrarESair(token);
    await post(amb, token, `/api/sessoes/${id}/pagamentos`, { metodo: 'CARTAO', cartao: { token: 'tok-demo-1', final: '4242' } });
    // Pagou R$ 8, ficou mais tempo e o prazo para sair venceu.
    await amb.db.query(
      `UPDATE sessoes SET liberada_ate = now() - interval '1 minute', entrada_em = now() - interval '50 minutes'
       WHERE id = $1`,
      [id],
    );
    const abrir = await post(amb, token, `/api/sessoes/${id}/abrir-saida`);
    expect(abrir.statusCode).toBe(409);
    expect(abrir.json().erro).toContain('prazo para sair acabou');

    const atual = (await get(amb, token, '/api/sessoes/atual')).json().sessao;
    expect(atual).toMatchObject({ status: 'ATIVA', valorAtualCentavos: 1600, valorPagoCentavos: 800, valorDevidoCentavos: 800 });

    await post(amb, token, `/api/sessoes/${id}/saida`);
    const pix = (await post(amb, token, `/api/sessoes/${id}/pagamentos`, { metodo: 'PIX' })).json().pagamento;
    expect(pix.valorCentavos).toBe(800);
  });

  it('operador encerra manualmente uma sessão aberta', async () => {
    const { token } = await amb.usuario('cliente');
    const id = (await post(amb, token, '/api/sessoes/entrada')).json().sessao.id;
    const abertas = (await get(amb, admin, '/api/admin/sessoes?escopo=abertas')).json().sessoes;
    expect(abertas.some((s: { id: string }) => s.id === id)).toBe(true);

    const r = await post(amb, admin, `/api/admin/sessoes/${id}/encerrar`, { motivo: 'Saiu pelo controle remoto' });
    expect(r.statusCode).toBe(200);
    expect(r.json().sessao).toMatchObject({ status: 'ENCERRADA', encerramento: 'MANUAL' });
  });

  it('nova tarifa vale só para sessões novas', async () => {
    const { token } = await amb.usuario('cliente');
    await post(amb, token, '/api/sessoes/entrada');
    const r = await amb.app.inject({
      method: 'PUT',
      url: '/api/admin/tarifa',
      headers: autorizacao(admin),
      payload: { fracaoMin: 60, valorFracaoCentavos: 1000, toleranciaMin: 10, teto24hCentavos: 5000, janelaSaidaMin: 10 },
    });
    expect(r.statusCode).toBe(200);
    expect((await amb.app.inject({ method: 'GET', url: '/api/tarifa' })).json().tarifa).toMatchObject({
      fracaoMin: 60,
      valorFracaoCentavos: 1000,
    });
    const antiga = (await get(amb, token, '/api/sessoes/atual')).json().sessao;
    expect(antiga.tarifa.fracaoMin).toBe(30);
  });

  it('cliente não mexe na tarifa', async () => {
    const { token } = await amb.usuario('cliente');
    const r = await amb.app.inject({
      method: 'PUT',
      url: '/api/admin/tarifa',
      headers: autorizacao(token),
      payload: { fracaoMin: 1, valorFracaoCentavos: 1, toleranciaMin: 0, teto24hCentavos: null, janelaSaidaMin: 1 },
    });
    expect(r.statusCode).toBe(403);
  });

  it('resumo do dia para o painel', async () => {
    const r = (await get(amb, admin, '/api/admin/resumo')).json();
    expect(r.entradasHoje).toBeGreaterThanOrEqual(5);
    expect(r.recebidoHojeCentavos).toBeGreaterThanOrEqual(1600);
    expect(r.vagas.total).toBe(30);
  });
});

describe('lotação e portão que não abre', () => {
  it('estacionamento lotado recusa a entrada', async () => {
    const amb = await montarAmbiente({ config: { portao: { id: 'principal', nome: 'Portão', vagas: 1 } } });
    try {
      const a = (await amb.usuario('cliente')).token;
      const b = (await amb.usuario('cliente')).token;
      expect((await post(amb, a, '/api/sessoes/entrada')).statusCode).toBe(201);
      const r = await post(amb, b, '/api/sessoes/entrada');
      expect(r.statusCode).toBe(409);
      expect(r.json().erro).toBe('Estacionamento lotado no momento');
    } finally {
      await amb.fechar();
    }
  });

  it('se o portão não abre na entrada, a sessão é cancelada e dá para tentar de novo', async () => {
    const amb = await montarAmbiente({ simulador: { mudo: true } });
    try {
      const { token } = await amb.usuario('cliente');
      const r = await post(amb, token, '/api/sessoes/entrada');
      expect(r.statusCode).toBe(504);
      expect(r.json().sessao).toMatchObject({ status: 'CANCELADA', encerramento: 'PORTAO_NAO_ABRIU' });
      const atual = (await get(amb, token, '/api/sessoes/atual')).json();
      expect(atual.sessao).toBeNull();
      expect(atual.vagas.livres).toBe(30);
    } finally {
      await amb.fechar();
    }
  });
});
