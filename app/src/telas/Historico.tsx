import { api } from '../api';
import { Aviso, Carregando, TopoVoltar, Valor } from '../componentes/comuns';
import { useConsulta } from '../consulta';
import { dia, duracao, hora } from '../formatos';
import { ehEquipe, useLogin } from '../login';
import { Link, navegar } from '../rotas';
import type { ItemHistorico } from '../tipos';
import type { EstadoCliente } from './FluxoCliente';

function detalhe(item: ItemHistorico): string {
  const partes = [duracao(item.tempoMs)];
  if (item.metodos.length) partes.push(item.metodos.map((m) => (m === 'PIX' ? 'Pix' : 'Cartão')).join(' + '));
  else if (item.encerramento === 'MANUAL') partes.push('encerrada pelo estacionamento');
  else if (item.valorPagoCentavos === 0) partes.push('sem cobrança');
  return partes.join(' · ');
}

export function Historico({ estado }: { estado: EstadoCliente }) {
  const { usuario, sair } = useLogin();
  const consulta = useConsulta(() => api<{ sessoes: ItemHistorico[] }>('/sessoes/minhas'), null);
  const itens = consulta.dados?.sessoes ?? [];

  const sairDaConta = async () => {
    await sair();
    navegar('/entrar', { substituir: true });
  };

  return (
    <main className="tela">
      <TopoVoltar titulo="HISTÓRICO" voltar="/" />

      {estado.sessao && (
        <Aviso tipo="info">
          Você está com uma sessão aberta. <Link para="/">Voltar para ela</Link>
        </Aviso>
      )}

      <section aria-label="Últimas permanências" className="pilha pilha--10">
        <span className="rotulo">ÚLTIMAS PERMANÊNCIAS</span>
        {!consulta.carregado && <Carregando />}
        {consulta.erro && <Aviso>{consulta.erro}</Aviso>}
        {consulta.carregado && !consulta.erro && itens.length === 0 && (
          <p className="texto-suave texto-13">Nenhuma permanência ainda. Elas aparecem aqui depois que você sair.</p>
        )}
        {itens.map((item) => (
          <div key={item.id} className="item-historico">
            <div className="pilha pilha--3">
              <span className="item-historico-dia">{dia(item.entradaEm)}</span>
              <span className="texto-13 forte">
                {hora(item.entradaEm)} às {item.saidaEm ? hora(item.saidaEm) : '—'}
              </span>
              <span className="texto-mini">{detalhe(item)}</span>
            </div>
            <Valor centavos={item.valorPagoCentavos} className="valor--historico destaque" />
          </div>
        ))}
      </section>

      <div className="espaco" />

      {ehEquipe(usuario) && (
        <Link para="/painel" className="botao botao--contorno">
          ABRIR PAINEL DO OPERADOR
        </Link>
      )}

      <section aria-label="Conta" className="bloco-escuro bloco-conta">
        <span className="pilha pilha--2">
          <span className="rotulo">CONTA</span>
          <span className="texto-14 forte">{usuario?.email}</span>
        </span>
        <button type="button" className="botao-texto" onClick={sairDaConta}>
          Sair da conta
        </button>
      </section>
    </main>
  );
}
