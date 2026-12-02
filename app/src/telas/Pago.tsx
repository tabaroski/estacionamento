import { useEffect, useState } from 'react';
import { api, ErroApi, mensagemDeErro } from '../api';
import { Aviso, BotaoContato, Sobreposicao } from '../componentes/comuns';
import { IconeOk, IconePortao } from '../componentes/icones';
import { hora, reais, regressiva } from '../formatos';
import { useAgora } from '../relogio';
import { navegar } from '../rotas';
import type { Sessao } from '../tipos';
import type { EstadoCliente } from './FluxoCliente';

const nomeMetodo = (m: string) => (m === 'PIX' ? 'Pix' : 'Cartão');

export function Pago({ estado, sessao }: { estado: EstadoCliente; sessao: Sessao }) {
  const agora = useAgora();
  const [abrindo, definirAbrindo] = useState(false);
  const [erro, definirErro] = useState<string | null>(null);

  const limite = sessao.liberadaAte ? Date.parse(sessao.liberadaAte) : agora;
  const restante = limite - agora;
  const acabou = restante <= 0;
  const { atualizar } = estado;

  // Prazo acabou: a próxima consulta traz a sessão de volta para "ativa" (paga só a diferença).
  useEffect(() => {
    if (acabou) atualizar();
  }, [acabou, atualizar]);

  const pagamento = sessao.pagamentoAprovado;

  const abrir = async () => {
    definirErro(null);
    definirAbrindo(true);
    try {
      const r = await api<{ sessao: Sessao }>(`/sessoes/${sessao.id}/abrir-saida`, { metodo: 'POST' });
      estado.definirSessao(r.sessao);
      navegar('/ate-logo', { substituir: true });
    } catch (e) {
      definirErro(mensagemDeErro(e));
      if (e instanceof ErroApi && e.status === 409) atualizar();
      definirAbrindo(false);
    }
  };

  return (
    <main className="tela tela--pago">
      <div className="pilha pilha--centro">
        <span className="circulo-ok">
          <IconeOk />
        </span>
        <h1 className="titulo titulo--44 centro">{pagamento ? 'PAGAMENTO APROVADO' : 'SAÍDA LIBERADA'}</h1>
        <p className="texto-suave">
          {pagamento
            ? `${reais(pagamento.valorCentavos)} · ${nomeMetodo(pagamento.metodo)}${sessao.pagoEm ? ` · ${hora(sessao.pagoEm)}` : ''}`
            : 'Dentro da tolerância, sem nada a pagar.'}
        </p>
      </div>

      <section aria-label="Tempo para sair" className="cartao cartao--centro cartao--grande">
        <span className="rotulo">VOCÊ TEM</span>
        <span className="contagem destaque">{regressiva(Math.max(0, restante))}</span>
        <span className="texto-15">para sair pelo portão</span>
        <div className="divisoria divisoria--clara divisoria--larga" />
        <span className="texto-mini centro">Depois desse prazo, o tempo extra é cobrado.</span>
      </section>

      <div className="espaco" />

      <div className="acoes">
        {erro && <Aviso>{erro}</Aviso>}
        <button
          type="button"
          className="botao botao--primario"
          onClick={abrir}
          disabled={abrindo || acabou || !estado.portao?.online}
        >
          <IconePortao />
          ABRIR PORTÃO PARA SAIR
        </button>
        <p className="texto-pequeno centro">Toque quando o carro estiver em frente ao portão.</p>
        <BotaoContato texto="Portão não abriu? Fale com a gente" mensagem="Olá! Paguei pelo app e o portão não abriu." />
      </div>

      {abrindo && <Sobreposicao titulo="ABRINDO O PORTÃO…" texto="Boa viagem!" />}
    </main>
  );
}
