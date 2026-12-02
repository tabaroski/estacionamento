import { api } from '../api';
import { Carregando, FaixaSlogan, Valor } from '../componentes/comuns';
import { IconeOk } from '../componentes/icones';
import { useConsulta } from '../consulta';
import { duracao, hora } from '../formatos';
import { navegar } from '../rotas';
import type { ItemHistorico } from '../tipos';

const nomesMetodos = (m: string[]) => m.map((x) => (x === 'PIX' ? 'Pix' : 'Cartão')).join(' + ');

/** Depois de sair: resumo da última permanência. */
export function AteLogo() {
  const consulta = useConsulta(() => api<{ sessoes: ItemHistorico[] }>('/sessoes/minhas'), null);
  const ultima = consulta.dados?.sessoes[0];

  return (
    <main className="tela tela--pago">
      <div className="pilha pilha--centro">
        <span className="circulo-ok">
          <IconeOk />
        </span>
        <h1 className="titulo titulo--44 centro">ATÉ LOGO!</h1>
        <p className="texto-suave centro">Portão aberto. Obrigado por estacionar com a gente.</p>
      </div>

      {!consulta.carregado ? (
        <Carregando />
      ) : (
        ultima && (
          <section aria-label="Resumo" className="cartao cartao--resumo">
            <div className="linha-resumo">
              <span>Entrada e saída</span>
              <strong>
                {hora(ultima.entradaEm)} às {ultima.saidaEm ? hora(ultima.saidaEm) : '—'}
              </strong>
            </div>
            <div className="linha-resumo">
              <span>Tempo</span>
              <strong>{duracao(ultima.tempoMs)}</strong>
            </div>
            {ultima.metodos.length > 0 && (
              <div className="linha-resumo">
                <span>Pagamento</span>
                <strong>{nomesMetodos(ultima.metodos)}</strong>
              </div>
            )}
            <div className="divisoria divisoria--clara" />
            <div className="linha-total">
              <span className="bebas">PAGO</span>
              <Valor centavos={ultima.valorPagoCentavos} className="valor--total destaque" />
            </div>
          </section>
        )
      )}

      <div className="espaco" />
      <div className="acoes">
        <button type="button" className="botao botao--primario" onClick={() => navegar('/', { substituir: true })}>
          VOLTAR AO INÍCIO
        </button>
        <FaixaSlogan />
      </div>
    </main>
  );
}
