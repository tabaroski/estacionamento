import { useEffect, useState } from 'react';
import { api, mensagemDeErro } from '../api';
import { Aviso, BotaoContato, SituacaoPortao, Topo, Valor } from '../componentes/comuns';
import { IconeRelogio } from '../componentes/icones';
import { calcularValor, cronometro, descreverFracoes, dia, fracoes, hora, nomeFracao, reais } from '../formatos';
import { useAgora } from '../relogio';
import { navegar } from '../rotas';
import type { Sessao, Tarifa } from '../tipos';
import type { EstadoCliente } from './FluxoCliente';

const MIN = 60_000;

/** Quando o valor muda de novo e para quanto vai. */
function proximaMudanca(entradaMs: number, tempoMs: number, t: Tarifa): { em: number; valor: number } | null {
  const atual = calcularValor(tempoMs, t);
  let alvo = tempoMs <= t.toleranciaMin * MIN ? t.toleranciaMin * MIN + 1 : fracoes(tempoMs, t) * t.fracaoMin * MIN + 1;
  // Com diária, o valor pode parar de subir: procura a próxima fração que muda o total (no máximo 1 dia à frente).
  for (let i = 0; i < 24 * 60; i++) {
    const valor = calcularValor(alvo, t);
    if (valor !== atual) return { em: entradaMs + alvo, valor };
    alvo += t.fracaoMin * MIN;
  }
  return null;
}

function textoDaFracao(fracaoMin: number): string {
  if (fracaoMin === 30) return 'A próxima meia hora';
  if (fracaoMin === 60) return 'A próxima hora';
  return `A próxima fração (${nomeFracao(fracaoMin)})`;
}

export function SessaoAberta({ estado, sessao }: { estado: EstadoCliente; sessao: Sessao }) {
  const agora = useAgora();
  const [saindo, definirSaindo] = useState(false);
  const [fechando, definirFechando] = useState(false);
  const [mensagem, definirMensagem] = useState<{ tipo: 'erro' | 'ok'; texto: string } | null>(null);

  useEffect(() => {
    if (!mensagem) return;
    const id = setTimeout(() => definirMensagem(null), 5000);
    return () => clearTimeout(id);
  }, [mensagem]);

  const t = sessao.tarifa;
  const entradaMs = Date.parse(sessao.entradaEm);
  // Pelo menos 1 ms: a primeira fração já conta no instante da entrada.
  const tempo = Math.max(1, agora - entradaMs);
  const valor = calcularValor(tempo, t);
  const n = fracoes(tempo, t);
  const pago = sessao.valorPagoCentavos;
  const proxima = proximaMudanca(entradaMs, tempo, t);
  const relogio = cronometro(tempo);
  const diaEntrada = dia(sessao.entradaEm, new Date(agora));

  const detalheValor =
    valor === 0
      ? 'Dentro da tolerância'
      : valor === n * t.valorFracaoCentavos
        ? `${descreverFracoes(n, t.fracaoMin)} de ${reais(t.valorFracaoCentavos)}`
        : 'Conforme a tabela, com a diária';

  const fecharPortao = async () => {
    definirFechando(true);
    definirMensagem(null);
    try {
      await api('/comandos', { metodo: 'POST', corpo: { acao: 'FECHAR', origem: 'APP' } });
      definirMensagem({ tipo: 'ok', texto: 'Comando enviado. O portão está fechando.' });
      estado.atualizar();
    } catch (e) {
      definirMensagem({ tipo: 'erro', texto: mensagemDeErro(e) });
    } finally {
      definirFechando(false);
    }
  };

  const sair = async () => {
    definirSaindo(true);
    definirMensagem(null);
    try {
      const r = await api<{ sessao: Sessao }>(`/sessoes/${sessao.id}/saida`, { metodo: 'POST' });
      estado.definirSessao(r.sessao);
      navegar(r.sessao.status === 'PAGA' ? '/pago' : '/pagamento');
    } catch (e) {
      definirMensagem({ tipo: 'erro', texto: mensagemDeErro(e) });
      definirSaindo(false);
    }
  };

  return (
    <main className="tela">
      <Topo />

      <div className="linha-entre">
        <span className="selo">SESSÃO ATIVA</span>
        <SituacaoPortao portao={estado.portao} />
      </div>

      <section aria-label="Tempo no estacionamento" className="cartao cartao--centro cartao--grande">
        <span className="rotulo">TEMPO NO ESTACIONAMENTO</span>
        <span className="cronometro" aria-live="off">
          {relogio.horasMinutos}
          <span className="cronometro-segundos">:{relogio.segundos}</span>
        </span>
        <span className="texto-suave">
          Entrada {diaEntrada === 'Hoje' ? 'hoje' : diaEntrada === 'Ontem' ? 'ontem' : `em ${diaEntrada}`} às {hora(sessao.entradaEm)}
        </span>
      </section>

      <section aria-label="Valor até agora" className="bloco-escuro">
        <span className="rotulo">VALOR ATÉ AGORA</span>
        <Valor centavos={valor} className="valor--grande destaque" />
        <span className="texto-suave texto-13">{detalheValor}</span>
        {pago > 0 && (
          <span className="texto-13">
            Já pago {reais(pago)} · <strong className="destaque">falta {reais(Math.max(0, valor - pago))}</strong>
          </span>
        )}
        {proxima && (
          <>
            <div className="divisoria" />
            <span className="linha-icone texto-13">
              <IconeRelogio tamanho={18} />
              {valor === 0
                ? `Grátis até as ${hora(new Date(proxima.em).toISOString())}`
                : `${textoDaFracao(t.fracaoMin)} começa às ${hora(new Date(proxima.em).toISOString())}`}
            </span>
          </>
        )}
      </section>

      {pago > 0 && (
        <Aviso tipo="info">O prazo para sair depois do pagamento acabou. Ao sair, você paga só a diferença.</Aviso>
      )}

      <div className="espaco" />

      <div className="acoes">
        {mensagem && <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>}
        <button
          type="button"
          className="botao botao--contorno"
          onClick={fecharPortao}
          disabled={fechando || !estado.portao?.online}
        >
          {fechando ? 'ENVIANDO…' : 'FECHAR PORTÃO'}
        </button>
        <button type="button" className="botao botao--primario" onClick={sair} disabled={saindo}>
          {saindo ? 'CALCULANDO…' : 'SAIR E PAGAR'}
        </button>
        <BotaoContato />
      </div>
    </main>
  );
}
