import { useState, type FormEvent } from 'react';
import { api, mensagemDeErro } from '../api';
import { Aviso, Carregando } from '../componentes/comuns';
import { useConsulta } from '../consulta';
import { calcularValor, dia, duracao, hora, reais } from '../formatos';
import { useAgora } from '../relogio';
import type { Resumo, Sessao } from '../tipos';
import { EtiquetaSessao } from './etiquetas';

const tempoDe = (s: Sessao, agora: number) =>
  s.status === 'ATIVA' ? Math.max(0, agora - Date.parse(s.entradaEm)) : s.tempoMs;

const valorDe = (s: Sessao, agora: number) =>
  s.status === 'ATIVA' ? calcularValor(tempoDe(s, agora), s.tarifa) : s.valorAtualCentavos;

function quando(iso: string): string {
  const d = dia(iso);
  return d === 'Hoje' ? hora(iso) : `${d} ${hora(iso)}`;
}

function Cliente({ s }: { s: Sessao }) {
  return (
    <span className="pilha pilha--2">
      <span className="forte">{s.usuario?.nome ?? '—'}</span>
      <span className="texto-mini">{s.usuario?.email}</span>
    </span>
  );
}

export function Sessoes() {
  const agora = useAgora();
  const resumo = useConsulta(() => api<Resumo>('/admin/resumo'), 3000);
  const abertas = useConsulta(() => api<{ sessoes: Sessao[] }>('/admin/sessoes?escopo=abertas'), 3000);
  const recentes = useConsulta(() => api<{ sessoes: Sessao[] }>('/admin/sessoes?escopo=recentes'), 5000);
  const [encerrando, definirEncerrando] = useState<string | null>(null);
  const [motivo, definirMotivo] = useState('');
  const [erro, definirErro] = useState<string | null>(null);

  const r = resumo.dados;
  const listaAbertas = abertas.dados?.sessoes ?? [];
  const listaFechadas = (recentes.dados?.sessoes ?? [])
    .filter((s) => s.status === 'ENCERRADA' || s.status === 'CANCELADA')
    .slice(0, 15);

  const encerrar = async (e: FormEvent, id: string) => {
    e.preventDefault();
    definirErro(null);
    try {
      await api(`/admin/sessoes/${id}/encerrar`, { metodo: 'POST', corpo: { motivo } });
      definirEncerrando(null);
      definirMotivo('');
      abertas.recarregar();
      recentes.recarregar();
      resumo.recarregar();
    } catch (err) {
      definirErro(mensagemDeErro(err));
    }
  };

  return (
    <>
      <div className="kpis">
        <div className="kpi">
          <span className="rotulo">VAGAS LIVRES</span>
          <span className="kpi-numero destaque">{r ? r.vagas.livres : '—'}</span>
          <span className="texto-mini">{r ? `de ${r.vagas.total} vagas` : ''}</span>
        </div>
        <div className="kpi">
          <span className="rotulo">NO PÁTIO AGORA</span>
          <span className="kpi-numero">{r ? r.vagas.ocupadas : '—'}</span>
          <span className="texto-mini">carros com sessão aberta</span>
        </div>
        <div className="kpi">
          <span className="rotulo">ENTRADAS HOJE</span>
          <span className="kpi-numero">{r ? r.entradasHoje : '—'}</span>
          <span className="texto-mini">pelo app</span>
        </div>
        <div className="kpi">
          <span className="rotulo">RECEBIDO HOJE</span>
          <span className="kpi-numero destaque">{r ? reais(r.recebidoHojeCentavos) : '—'}</span>
          <span className="texto-mini">{r ? `${r.pagamentosHoje} pagamento${r.pagamentosHoje === 1 ? '' : 's'}` : ''}</span>
        </div>
      </div>

      <section className="pilha pilha--10">
        <h2 className="subtitulo-painel">NO PÁTIO AGORA</h2>
        {erro && <Aviso>{erro}</Aviso>}
        {!abertas.carregado ? (
          <Carregando />
        ) : listaAbertas.length === 0 ? (
          <p className="vazio">Nenhum carro com sessão aberta.</p>
        ) : (
          <div className="tabela-moldura">
            <table className="tabela">
              <thead>
                <tr>
                  <th scope="col">CLIENTE</th>
                  <th scope="col">ENTRADA</th>
                  <th scope="col">TEMPO</th>
                  <th scope="col">VALOR</th>
                  <th scope="col">SITUAÇÃO</th>
                  <th scope="col">
                    <span className="sr">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {listaAbertas.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <Cliente s={s} />
                    </td>
                    <td>{quando(s.entradaEm)}</td>
                    <td>{duracao(tempoDe(s, agora))}</td>
                    <td className="forte">
                      {reais(valorDe(s, agora))}
                      {s.valorPagoCentavos > 0 && (
                        <span className="texto-mini bloco">pago {reais(s.valorPagoCentavos)}</span>
                      )}
                    </td>
                    <td>
                      <EtiquetaSessao sessao={s} />
                    </td>
                    <td className="direita">
                      {encerrando === s.id ? (
                        <form className="encerrar" onSubmit={(e) => encerrar(e, s.id)}>
                          <input
                            autoFocus
                            placeholder="Motivo (ex.: saiu pelo controle)"
                            value={motivo}
                            onChange={(e) => definirMotivo(e.target.value)}
                            aria-label="Motivo do encerramento"
                          />
                          <button type="submit" className="botao-pequeno botao-pequeno--primario" disabled={motivo.trim().length < 3}>
                            ENCERRAR
                          </button>
                          <button type="button" className="botao-texto" onClick={() => definirEncerrando(null)}>
                            Cancelar
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          className="botao-pequeno botao-pequeno--contorno"
                          onClick={() => {
                            definirEncerrando(s.id);
                            definirMotivo('');
                            definirErro(null);
                          }}
                        >
                          Encerrar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="pilha pilha--10">
        <h2 className="subtitulo-painel">ÚLTIMAS SAÍDAS</h2>
        {!recentes.carregado ? (
          <Carregando />
        ) : listaFechadas.length === 0 ? (
          <p className="vazio">Nenhuma sessão encerrada ainda.</p>
        ) : (
          <div className="tabela-moldura">
            <table className="tabela">
              <thead>
                <tr>
                  <th scope="col">CLIENTE</th>
                  <th scope="col">ENTRADA</th>
                  <th scope="col">SAÍDA</th>
                  <th scope="col">TEMPO</th>
                  <th scope="col">PAGO</th>
                  <th scope="col">SITUAÇÃO</th>
                </tr>
              </thead>
              <tbody>
                {listaFechadas.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <Cliente s={s} />
                    </td>
                    <td>{quando(s.entradaEm)}</td>
                    <td>{s.saidaEm ? quando(s.saidaEm) : <span className="apagado">—</span>}</td>
                    <td>{s.status === 'CANCELADA' ? <span className="apagado">—</span> : duracao(s.tempoMs)}</td>
                    <td className="forte">{reais(s.valorPagoCentavos)}</td>
                    <td>
                      <EtiquetaSessao sessao={s} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
