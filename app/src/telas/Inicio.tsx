import { useState, type ReactNode } from 'react';
import { api, ErroApi, mensagemDeErro } from '../api';
import { Aviso, BotaoContato, SituacaoPortao, Sobreposicao, Topo, Valor } from '../componentes/comuns';
import { IconeMais, IconeMeiaHora, IconePortao, IconeRelogio } from '../componentes/icones';
import { useConsulta } from '../consulta';
import { nomeEstado, nomeFracao, primeiroNome } from '../formatos';
import { useLogin } from '../login';
import { navegar } from '../rotas';
import type { Sessao, Tarifa } from '../tipos';
import type { EstadoCliente } from './FluxoCliente';

export function Inicio({ estado }: { estado: EstadoCliente }) {
  const { usuario } = useLogin();
  const { portao, vagas } = estado;
  const tarifa = useConsulta(() => api<{ tarifa: Tarifa }>('/tarifa', { semLogin: true }), 60_000).dados?.tarifa;
  const [abrindo, definirAbrindo] = useState(false);
  const [erro, definirErro] = useState<string | null>(null);

  const lotado = vagas !== null && vagas.livres === 0;
  const offline = portao !== null && !portao.online;

  const entrar = async () => {
    definirErro(null);
    definirAbrindo(true);
    try {
      const r = await api<{ sessao: Sessao }>('/sessoes/entrada', { metodo: 'POST' });
      estado.definirSessao(r.sessao);
      navegar('/sessao');
    } catch (e) {
      definirErro(mensagemDeErro(e));
      if (e instanceof ErroApi && e.status === 409) estado.atualizar();
    } finally {
      definirAbrindo(false);
    }
  };

  return (
    <main className="tela">
      <Topo />

      <div className="saudacao">
        <h1 className="titulo titulo--grande">OLÁ{usuario ? `, ${primeiroNome(usuario.nome).toUpperCase()}` : ''}!</h1>
        <p className="texto-suave">Toque em entrar quando estiver em frente ao portão.</p>
      </div>

      <section aria-label="Situação agora" className="grade-2">
        <div className="cartao">
          <span className="rotulo">PORTÃO</span>
          <span className="numero-cartao">{portao ? nomeEstado[portao.estado] : '—'}</span>
          <SituacaoPortao portao={portao} />
        </div>
        <div className="cartao">
          <span className="rotulo">VAGAS LIVRES</span>
          <span className="numero-cartao destaque">{vagas ? vagas.livres : '—'}</span>
          <span className="texto-mini">{vagas ? `de ${vagas.total} vagas` : ''}</span>
        </div>
      </section>

      {tarifa && <TabelaPrecos tarifa={tarifa} />}

      <div className="espaco" />

      <div className="acoes">
        {erro && <Aviso>{erro}</Aviso>}
        {offline && <Aviso>O portão está sem conexão agora. Fale com o estacionamento.</Aviso>}
        {lotado && !offline && <Aviso tipo="info">Estacionamento lotado no momento.</Aviso>}
        <button
          type="button"
          className="botao botao--primario"
          onClick={entrar}
          disabled={abrindo || offline || lotado || !portao}
        >
          <IconePortao />
          ENTRAR NO ESTACIONAMENTO
        </button>
        <p className="texto-pequeno centro">O portão abre na hora e o tempo começa a contar.</p>
        <BotaoContato />
      </div>

      {abrindo && <Sobreposicao titulo="ABRINDO O PORTÃO…" texto="Aguarde a confirmação do portão." />}
    </main>
  );
}

function LinhaPreco({ icone, nome, detalhe, children }: { icone: ReactNode; nome: string; detalhe?: string; children: ReactNode }) {
  return (
    <div className="linha-preco">
      <span className="icone-preco">{icone}</span>
      <span className="linha-preco-nome">
        <span>{nome}</span>
        {detalhe && <span className="texto-mini">{detalhe}</span>}
      </span>
      <span className="linha-preco-valor">{children}</span>
    </div>
  );
}

export function TabelaPrecos({ tarifa }: { tarifa: Tarifa }) {
  const fracao = nomeFracao(tarifa.fracaoMin);
  const meiaHora = tarifa.fracaoMin === 30;
  return (
    <section aria-label="Tabela de preços" className="tabela-precos">
      <div className="faixa-amarela">TABELA DE PREÇOS</div>
      <div className="cartao cartao--lista">
        {tarifa.toleranciaMin > 0 && (
          <LinhaPreco icone={<IconeRelogio />} nome="TOLERÂNCIA" detalhe="para entrar e sair">
            <span className="linha-preco-texto">{tarifa.toleranciaMin} MIN GRÁTIS</span>
          </LinhaPreco>
        )}
        <LinhaPreco icone={<IconeMeiaHora />} nome={meiaHora ? 'MEIA HORA' : `ATÉ ${fracao.toUpperCase()}`}>
          <Valor centavos={tarifa.valorFracaoCentavos} />
        </LinhaPreco>
        {meiaHora && (
          <LinhaPreco icone={<IconeRelogio />} nome="1 HORA">
            <Valor centavos={tarifa.valorFracaoCentavos * 2} />
          </LinhaPreco>
        )}
        <LinhaPreco icone={<IconeMais />} nome="EXCEDENTE" detalhe={`cada ${fracao}`}>
          <Valor centavos={tarifa.valorFracaoCentavos} />
        </LinhaPreco>
        {tarifa.teto24hCentavos !== null && (
          <LinhaPreco icone={<IconeRelogio />} nome="DIÁRIA" detalhe="teto a cada 24 h">
            <Valor centavos={tarifa.teto24hCentavos} />
          </LinhaPreco>
        )}
      </div>
    </section>
  );
}
