import { useMemo, useState } from 'react';
import { api, baixar, mensagemDeErro } from '../api';
import { Aviso, Carregando } from '../componentes/comuns';
import { IconeBaixar } from '../componentes/icones';
import { useConsulta } from '../consulta';
import { dia, horaComSegundos } from '../formatos';
import { agoraServidor } from '../relogio';
import type { Comando, StatusComando } from '../tipos';
import { EtiquetaComando } from './etiquetas';

type Periodo = 'hoje' | '7d' | '30d' | 'tudo';

/** Meia-noite (horário de Brasília) de N dias atrás, em ISO. O Brasil não tem horário de verão desde 2019. */
export function inicioDoDia(diasAtras: number, agora = agoraServidor()): string {
  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(agora - diasAtras * 86_400_000));
  return new Date(`${ymd}T00:00:00-03:00`).toISOString();
}

const DIAS: Record<Periodo, number | null> = { hoje: 0, '7d': 6, '30d': 29, tudo: null };
const MOTIVO: Record<Comando['motivo'], string> = { ENTRADA: 'Entrada', SAIDA: 'Saída', MANUAL: 'Manual' };
const STATUS: StatusComando[] = ['EXECUTADO', 'SEM_RESPOSTA', 'EXPIRADO', 'RECUSADO', 'FALHOU', 'PENDENTE'];
const NOME_STATUS: Record<StatusComando, string> = {
  EXECUTADO: 'Executado',
  SEM_RESPOSTA: 'Sem resposta',
  EXPIRADO: 'Expirado',
  RECUSADO: 'Recusado',
  FALHOU: 'Falhou',
  PENDENTE: 'Aguardando',
};

function quando(iso: string | null) {
  if (!iso) return <span className="apagado">—</span>;
  const d = dia(iso);
  return (
    <>
      {horaComSegundos(iso)}
      {d !== 'Hoje' && <span className="texto-mini bloco">{d}</span>}
    </>
  );
}

function movimento(c: Comando) {
  if (!c.movimentouEm) return <span className="apagado">—</span>;
  // "Abriu"/"Fechou" só quando o portão parou no estado que o comando pediu.
  const verbo =
    c.acao === 'ABRIR' && c.estadoDepois === 'ABERTO'
      ? 'Abriu'
      : c.acao === 'FECHAR' && c.estadoDepois === 'FECHADO'
        ? 'Fechou'
        : 'Moveu';
  return `${verbo} ${horaComSegundos(c.movimentouEm)}`;
}

export function Comandos() {
  const [periodo, definirPeriodo] = useState<Periodo>('hoje');
  const [usuario, definirUsuario] = useState('');
  const [acao, definirAcao] = useState('');
  const [status, definirStatus] = useState('');
  const [aoVivo, definirAoVivo] = useState(true);
  const [erroCsv, definirErroCsv] = useState<string | null>(null);

  const busca = useMemo(() => {
    const p = new URLSearchParams();
    const dias = DIAS[periodo];
    if (dias !== null) p.set('de', inicioDoDia(dias));
    if (usuario.trim()) p.set('usuario', usuario.trim());
    if (acao) p.set('acao', acao);
    if (status) p.set('status', status);
    return p;
    // O período "hoje" é recalculado quando os filtros mudam; bom o bastante para o painel.
  }, [periodo, usuario, acao, status]);

  const consulta = useConsulta(
    () => api<{ comandos: Comando[] }>(`/admin/comandos?${busca.toString()}&limite=200`),
    aoVivo ? 2000 : null,
    busca.toString(),
  );
  const lista = consulta.dados?.comandos ?? [];

  const exportar = async () => {
    definirErroCsv(null);
    try {
      const hoje = inicioDoDia(0).slice(0, 10);
      await baixar(`/admin/comandos?${busca.toString()}&limite=500&formato=csv`, `comandos-${hoje}.csv`);
    } catch (e) {
      definirErroCsv(mensagemDeErro(e));
    }
  };

  return (
    <>
      <div className="filtros">
        <div className="filtro">
          <label htmlFor="f-periodo">PERÍODO</label>
          <select id="f-periodo" value={periodo} onChange={(e) => definirPeriodo(e.target.value as Periodo)}>
            <option value="hoje">Hoje</option>
            <option value="7d">Últimos 7 dias</option>
            <option value="30d">Últimos 30 dias</option>
            <option value="tudo">Tudo</option>
          </select>
        </div>
        <div className="filtro">
          <label htmlFor="f-usuario">USUÁRIO</label>
          <input
            id="f-usuario"
            placeholder="e-mail contém…"
            value={usuario}
            onChange={(e) => definirUsuario(e.target.value)}
          />
        </div>
        <div className="filtro">
          <label htmlFor="f-comando">COMANDO</label>
          <select id="f-comando" value={acao} onChange={(e) => definirAcao(e.target.value)}>
            <option value="">Todos</option>
            <option value="ABRIR">Abrir</option>
            <option value="FECHAR">Fechar</option>
          </select>
        </div>
        <div className="filtro">
          <label htmlFor="f-resultado">RESULTADO</label>
          <select id="f-resultado" value={status} onChange={(e) => definirStatus(e.target.value)}>
            <option value="">Todos</option>
            {STATUS.map((s) => (
              <option key={s} value={s}>
                {NOME_STATUS[s]}
              </option>
            ))}
          </select>
        </div>
        <label className="ao-vivo">
          <input type="checkbox" checked={aoVivo} onChange={(e) => definirAoVivo(e.target.checked)} />
          Ao vivo
        </label>
        <div className="espaco" />
        <button type="button" className="botao-pequeno botao-pequeno--amarelo" onClick={exportar}>
          <IconeBaixar />
          EXPORTAR CSV
        </button>
      </div>

      {erroCsv && <Aviso>{erroCsv}</Aviso>}
      {consulta.erro && <Aviso>{consulta.erro}</Aviso>}

      {!consulta.carregado ? (
        <Carregando />
      ) : (
        <div className="tabela-moldura">
          <table className="tabela tabela--larga">
            <thead>
              <tr>
                <th scope="col">ENVIADO</th>
                <th scope="col">EXECUTADO</th>
                <th scope="col">PORTÃO</th>
                <th scope="col">USUÁRIO</th>
                <th scope="col">COMANDO</th>
                <th scope="col">MOTIVO</th>
                <th scope="col">RESULTADO</th>
              </tr>
            </thead>
            <tbody>
              {lista.length === 0 ? (
                <tr>
                  <td colSpan={7} className="vazio">
                    Nenhum comando neste filtro.
                  </td>
                </tr>
              ) : (
                lista.map((c) => (
                  <tr key={c.id}>
                    <td>{quando(c.enviadoEm)}</td>
                    <td>{quando(c.executadoEm)}</td>
                    <td>{movimento(c)}</td>
                    <td>{c.usuario?.email ?? <span className="apagado">sistema</span>}</td>
                    <td className="forte">{c.acao}</td>
                    <td>
                      {MOTIVO[c.motivo]}
                      {c.origem === 'PAINEL' && <span className="texto-mini"> · painel</span>}
                    </td>
                    <td>
                      <EtiquetaComando status={c.status} erro={c.erro} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
      <p className="texto-mini">
        {lista.length} comando{lista.length === 1 ? '' : 's'} · horários de Brasília
      </p>
    </>
  );
}
