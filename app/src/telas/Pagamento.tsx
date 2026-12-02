import { useState } from 'react';
import { api, mensagemDeErro } from '../api';
import { Aviso, BotaoContato, SeloDemo, Sobreposicao, TopoVoltar, Valor } from '../componentes/comuns';
import { IconeAvancar, IconeCartao, IconePix } from '../componentes/icones';
import { dia, duracao, hora, reais } from '../formatos';
import { useLogin } from '../login';
import { navegar } from '../rotas';
import type { Pagamento as TipoPagamento, Sessao } from '../tipos';
import type { EstadoCliente } from './FluxoCliente';

export function ResumoPermanencia({ sessao }: { sessao: Sessao }) {
  const t = sessao.tarifa;
  const d = dia(sessao.entradaEm);
  const devido = sessao.valorDevidoCentavos;
  const pago = sessao.valorPagoCentavos;
  const porFracao = sessao.valorAtualCentavos === sessao.fracoes * t.valorFracaoCentavos;
  return (
    <section aria-label="Resumo da permanência" className="cartao cartao--resumo">
      <div className="linha-resumo">
        <span>Entrada</span>
        <strong>
          {d === 'Hoje' ? 'hoje' : d === 'Ontem' ? 'ontem' : d}, {hora(sessao.entradaEm)}
        </strong>
      </div>
      {sessao.saidaSolicitadaEm && (
        <div className="linha-resumo">
          <span>Saída</span>
          <strong>{hora(sessao.saidaSolicitadaEm)}</strong>
        </div>
      )}
      <div className="linha-resumo">
        <span>Tempo</span>
        <strong>{duracao(sessao.tempoMs)}</strong>
      </div>
      <div className="linha-resumo">
        <span>Cobrança</span>
        <strong>{porFracao ? `${sessao.fracoes} × ${reais(t.valorFracaoCentavos)}` : reais(sessao.valorAtualCentavos)}</strong>
      </div>
      {pago > 0 && (
        <div className="linha-resumo">
          <span>Já pago</span>
          <strong>− {reais(pago)}</strong>
        </div>
      )}
      <div className="divisoria divisoria--clara" />
      <div className="linha-total">
        <span className="bebas">{pago > 0 ? 'A PAGAR' : 'TOTAL'}</span>
        <Valor centavos={devido} className="valor--total destaque" />
      </div>
    </section>
  );
}

export function Pagamento({ estado, sessao }: { estado: EstadoCliente; sessao: Sessao }) {
  const { info } = useLogin();
  const [ocupado, definirOcupado] = useState<'pix' | 'voltar' | null>(null);
  const [erro, definirErro] = useState<string | null>(null);

  const pagarComPix = async () => {
    definirErro(null);
    definirOcupado('pix');
    try {
      const r = await api<{ pagamento: TipoPagamento; sessao: Sessao }>(`/sessoes/${sessao.id}/pagamentos`, {
        metodo: 'POST',
        corpo: { metodo: 'PIX' },
      });
      estado.definirSessao(r.sessao);
      navegar(`/pix/${r.pagamento.id}`);
    } catch (e) {
      definirErro(mensagemDeErro(e));
      definirOcupado(null);
    }
  };

  const continuar = async () => {
    definirErro(null);
    definirOcupado('voltar');
    try {
      const r = await api<{ sessao: Sessao }>(`/sessoes/${sessao.id}/continuar`, { metodo: 'POST' });
      estado.definirSessao(r.sessao);
      navegar('/sessao', { substituir: true });
    } catch (e) {
      definirErro(mensagemDeErro(e));
      definirOcupado(null);
    }
  };

  return (
    <main className="tela">
      <TopoVoltar titulo="PAGAMENTO" voltar={continuar} />

      <ResumoPermanencia sessao={sessao} />

      <section aria-label="Forma de pagamento" className="pilha">
        <div className="linha-entre">
          <span className="rotulo">COMO VOCÊ QUER PAGAR?</span>
          {info?.pagamentos === 'demo' && <SeloDemo />}
        </div>
        <button type="button" className="opcao opcao--destaque" onClick={pagarComPix} disabled={ocupado !== null}>
          <span className="opcao-icone opcao-icone--cheio">
            <IconePix />
          </span>
          <span className="opcao-texto">
            <strong>Pix</strong>
            <span>Aprovação na hora</span>
          </span>
          <IconeAvancar />
        </button>
        <button type="button" className="opcao" onClick={() => navegar('/cartao')} disabled={ocupado !== null}>
          <span className="opcao-icone">
            <IconeCartao />
          </span>
          <span className="opcao-texto">
            <strong>Cartão de crédito</strong>
            <span>À vista</span>
          </span>
          <IconeAvancar />
        </button>
      </section>

      {erro && <Aviso>{erro}</Aviso>}

      <div className="espaco" />

      <div className="acoes">
        <p className="texto-pequeno centro">O valor considera o tempo até você tocar em Sair.</p>
        <button type="button" className="botao botao--discreto" onClick={continuar} disabled={ocupado !== null}>
          Ainda não vou sair
        </button>
        <BotaoContato />
      </div>

      {ocupado === 'pix' && <Sobreposicao titulo="GERANDO O PIX…" />}
    </main>
  );
}
