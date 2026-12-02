import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { api, mensagemDeErro } from '../api';
import { Aviso, Carregando, SeloDemo, Sobreposicao, TopoVoltar, Valor } from '../componentes/comuns';
import { IconeCopiar, IconeRelogio } from '../componentes/icones';
import { useConsulta } from '../consulta';
import { copiarTexto } from '../copiar';
import { regressiva } from '../formatos';
import { useAgora } from '../relogio';
import { navegar } from '../rotas';
import type { Pagamento, Sessao } from '../tipos';
import type { EstadoCliente } from './FluxoCliente';

export function Pix({ estado, sessao, pagamentoId }: { estado: EstadoCliente; sessao: Sessao; pagamentoId: string }) {
  const consulta = useConsulta(
    () => api<{ pagamento: Pagamento; sessao: Sessao | null }>(`/pagamentos/${pagamentoId}`),
    2000,
    pagamentoId,
  );
  const agora = useAgora();
  const [qr, definirQr] = useState<string | null>(null);
  const [copiado, definirCopiado] = useState<boolean | null>(null);
  const [ocupado, definirOcupado] = useState<'simular' | 'novo' | null>(null);
  const [erro, definirErro] = useState<string | null>(null);

  const pagamento = consulta.dados?.pagamento ?? null;
  const { definirSessao } = estado;

  // Banco confirmou: a sessão vira PAGA e o fluxo leva para a tela de saída.
  useEffect(() => {
    const d = consulta.dados;
    if (d?.pagamento.status === 'APROVADO' && d.sessao) definirSessao(d.sessao);
  }, [consulta.dados, definirSessao]);

  useEffect(() => {
    const texto = pagamento?.pixCopiaCola;
    if (!texto) return;
    let vivo = true;
    QRCode.toString(texto, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#111111', light: '#FFFFFF' },
    })
      .then((svg) => vivo && definirQr(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`))
      .catch(() => vivo && definirQr(null));
    return () => {
      vivo = false;
    };
  }, [pagamento?.pixCopiaCola]);

  useEffect(() => {
    if (copiado === null) return;
    const id = setTimeout(() => definirCopiado(null), 3000);
    return () => clearTimeout(id);
  }, [copiado]);

  if (!pagamento) {
    return (
      <main className="tela">
        <TopoVoltar titulo="PAGUE COM PIX" voltar="/pagamento" />
        {consulta.erro ? <Aviso>{consulta.erro}</Aviso> : <Carregando />}
      </main>
    );
  }

  const restante = pagamento.expiraEm ? Date.parse(pagamento.expiraEm) - agora : null;
  const expirado = pagamento.status === 'EXPIRADO' || (pagamento.status === 'PENDENTE' && restante !== null && restante <= 0);
  const cancelado = pagamento.status === 'CANCELADO';

  const copiar = async () => {
    if (pagamento.pixCopiaCola) definirCopiado(await copiarTexto(pagamento.pixCopiaCola));
  };

  const simular = async () => {
    definirErro(null);
    definirOcupado('simular');
    try {
      const r = await api<{ pagamento: Pagamento; sessao: Sessao | null }>(
        `/pagamentos/${pagamento.id}/simular-aprovacao`,
        { metodo: 'POST' },
      );
      if (r.sessao) definirSessao(r.sessao);
      navegar('/pago', { substituir: true });
    } catch (e) {
      definirErro(mensagemDeErro(e));
      definirOcupado(null);
      consulta.recarregar();
    }
  };

  const gerarOutro = async () => {
    definirErro(null);
    definirOcupado('novo');
    try {
      const r = await api<{ pagamento: Pagamento; sessao: Sessao }>(`/sessoes/${sessao.id}/pagamentos`, {
        metodo: 'POST',
        corpo: { metodo: 'PIX' },
      });
      definirSessao(r.sessao);
      definirQr(null);
      navegar(`/pix/${r.pagamento.id}`, { substituir: true });
    } catch (e) {
      definirErro(mensagemDeErro(e));
    } finally {
      definirOcupado(null);
    }
  };

  return (
    <main className="tela tela--justa">
      <TopoVoltar titulo="PAGUE COM PIX" voltar="/pagamento" />

      <div className="linha-valor">
        <Valor centavos={pagamento.valorCentavos} className="valor--total destaque" />
        {!expirado && !cancelado && restante !== null && (
          <span className="linha-icone texto-13 texto-suave">
            <IconeRelogio tamanho={16} />
            Expira em {regressiva(restante)}
          </span>
        )}
      </div>

      {expirado || cancelado ? (
        <section className="cartao cartao--centro pilha">
          <span className="titulo">{expirado ? 'ESTE PIX EXPIROU' : 'ESTE PIX FOI CANCELADO'}</span>
          <p className="texto-suave centro texto-13">
            {expirado ? 'Gere um novo código para pagar.' : 'Você escolheu outra forma de pagamento.'}
          </p>
          {expirado ? (
            <button type="button" className="botao botao--primario" onClick={gerarOutro} disabled={ocupado !== null}>
              GERAR NOVO PIX
            </button>
          ) : (
            <button type="button" className="botao botao--contorno" onClick={() => navegar('/pagamento')}>
              ESCOLHER COMO PAGAR
            </button>
          )}
        </section>
      ) : (
        <>
          <section aria-label="QR code" className="cartao cartao--centro cartao--qr">
            {qr ? (
              <img className="qr" src={qr} alt="QR code do Pix" width={208} height={208} />
            ) : (
              <span className="qr qr--vazio" />
            )}
            <p className="texto-suave centro texto-13">
              No app do seu banco, escolha Pix e leia o QR code ou use o copia e cola.
            </p>
          </section>

          <section aria-label="Pix copia e cola" className="pilha pilha--8">
            <span className="rotulo">PIX COPIA E COLA</span>
            <div className="copia-cola">
              <div className="copia-cola-texto">{pagamento.pixCopiaCola}</div>
              <button type="button" className="botao-copiar" onClick={copiar}>
                <IconeCopiar />
                {copiado ? 'COPIADO' : 'COPIAR'}
              </button>
            </div>
            {copiado === false && (
              <span className="texto-mini">Não deu para copiar aqui. Toque e segure o código para copiar.</span>
            )}
          </section>
        </>
      )}

      {erro && <Aviso>{erro}</Aviso>}

      <div className="espaco" />

      {pagamento.demonstracao && !expirado && !cancelado && (
        <div className="caixa-demo caixa-demo--forte">
          <SeloDemo />
          <p>Este QR code é de demonstração e não funciona no banco. Simule a confirmação do banco:</p>
          <button type="button" className="botao botao--primario" onClick={simular} disabled={ocupado !== null}>
            SIMULAR PIX APROVADO
          </button>
        </div>
      )}

      {!expirado && !cancelado && (
        <div className="aguardando">
          <span className="anel anel--pequeno" aria-hidden="true" />
          <span className="pilha pilha--2">
            <strong>Aguardando o pagamento…</strong>
            <span className="texto-mini">Esta tela muda sozinha quando o banco confirmar.</span>
          </span>
        </div>
      )}

      {ocupado === 'simular' && <Sobreposicao titulo="CONFIRMANDO…" />}
    </main>
  );
}
