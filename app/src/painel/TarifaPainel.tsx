import { useEffect, useState, type FormEvent } from 'react';
import { api, mensagemDeErro } from '../api';
import { Aviso, Carregando } from '../componentes/comuns';
import { useConsulta } from '../consulta';
import { calcularValor, dia, duracao, hora, reais, valorSemMoeda } from '../formatos';
import { useLogin } from '../login';
import type { Tarifa } from '../tipos';
import { lerReais } from '../validacao';

const EXEMPLOS_MIN = [15, 30, 31, 60, 70, 120, 180, 300, 600, 1440];

interface Formulario {
  valorFracao: string;
  fracaoMin: string;
  toleranciaMin: string;
  temDiaria: boolean;
  diaria: string;
  janelaSaidaMin: string;
}

function doFormulario(f: Formulario): Omit<Tarifa, 'id' | 'vigenteDesde'> | string {
  const valorFracaoCentavos = lerReais(f.valorFracao);
  const fracaoMin = Number(f.fracaoMin);
  const toleranciaMin = Number(f.toleranciaMin || '0');
  const janelaSaidaMin = Number(f.janelaSaidaMin);
  const teto24hCentavos = f.temDiaria ? lerReais(f.diaria) : null;
  if (valorFracaoCentavos === null) return 'Informe o valor da fração.';
  if (!Number.isInteger(fracaoMin) || fracaoMin < 1 || fracaoMin > 1440) return 'A fração vai de 1 a 1440 minutos.';
  if (!Number.isInteger(toleranciaMin) || toleranciaMin < 0 || toleranciaMin > 120) return 'Tolerância de 0 a 120 minutos.';
  if (!Number.isInteger(janelaSaidaMin) || janelaSaidaMin < 1 || janelaSaidaMin > 120) {
    return 'O prazo para sair vai de 1 a 120 minutos.';
  }
  if (f.temDiaria && (teto24hCentavos === null || teto24hCentavos < 1)) return 'Informe o valor da diária.';
  if (teto24hCentavos !== null && teto24hCentavos < valorFracaoCentavos) {
    return 'A diária não pode ser menor que o valor de uma fração.';
  }
  return { valorFracaoCentavos, fracaoMin, toleranciaMin, teto24hCentavos, janelaSaidaMin };
}

export function TarifaPainel() {
  const { usuario } = useLogin();
  const admin = usuario?.papel === 'admin';
  const consulta = useConsulta(() => api<{ tarifa: Tarifa }>('/tarifa', { semLogin: true }), null);
  const atual = consulta.dados?.tarifa;
  const [f, definirF] = useState<Formulario | null>(null);
  const [retorno, definirRetorno] = useState<{ ok: boolean; texto: string } | null>(null);
  const [salvando, definirSalvando] = useState(false);

  useEffect(() => {
    if (!atual) return;
    definirF({
      valorFracao: valorSemMoeda(atual.valorFracaoCentavos),
      fracaoMin: String(atual.fracaoMin),
      toleranciaMin: String(atual.toleranciaMin),
      temDiaria: atual.teto24hCentavos !== null,
      diaria: atual.teto24hCentavos !== null ? valorSemMoeda(atual.teto24hCentavos) : '',
      janelaSaidaMin: String(atual.janelaSaidaMin),
    });
  }, [atual]);

  if (!f || !atual) return consulta.erro ? <Aviso>{consulta.erro}</Aviso> : <Carregando />;

  const mudar = <K extends keyof Formulario>(campo: K, valor: Formulario[K]) => {
    definirF({ ...f, [campo]: valor });
    definirRetorno(null);
  };
  const proposta = doFormulario(f);
  const simulacao = typeof proposta === 'string' ? null : { ...atual, ...proposta };

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (typeof proposta === 'string') return definirRetorno({ ok: false, texto: proposta });
    definirSalvando(true);
    try {
      await api('/admin/tarifa', { metodo: 'PUT', corpo: proposta });
      definirRetorno({
        ok: true,
        texto: 'Tarifa salva. Vale para as próximas entradas; quem já está no pátio paga pela tarifa da entrada.',
      });
      consulta.recarregar();
    } catch (err) {
      definirRetorno({ ok: false, texto: mensagemDeErro(err) });
    } finally {
      definirSalvando(false);
    }
  };

  return (
    <div className="tarifa-grade">
      <form className="cartao-painel pilha" onSubmit={salvar}>
        <h2 className="subtitulo-painel">REGRA DE COBRANÇA</h2>
        <p className="texto-mini">
          Em vigor desde {dia(atual.vigenteDesde).toLowerCase()} às {hora(atual.vigenteDesde)}.
          {!admin && ' Só o administrador pode mudar.'}
        </p>
        <fieldset disabled={!admin || salvando} className="campos-tarifa">
          <div className="filtro">
            <label htmlFor="t-valor">VALOR DA FRAÇÃO (R$)</label>
            <input id="t-valor" inputMode="decimal" value={f.valorFracao} onChange={(e) => mudar('valorFracao', e.target.value)} />
          </div>
          <div className="filtro">
            <label htmlFor="t-fracao">FRAÇÃO (MIN)</label>
            <input id="t-fracao" inputMode="numeric" value={f.fracaoMin} onChange={(e) => mudar('fracaoMin', e.target.value)} />
          </div>
          <div className="filtro">
            <label htmlFor="t-tolerancia">TOLERÂNCIA (MIN)</label>
            <input
              id="t-tolerancia"
              inputMode="numeric"
              value={f.toleranciaMin}
              onChange={(e) => mudar('toleranciaMin', e.target.value)}
            />
          </div>
          <div className="filtro">
            <label htmlFor="t-janela">PRAZO PARA SAIR (MIN)</label>
            <input
              id="t-janela"
              inputMode="numeric"
              value={f.janelaSaidaMin}
              onChange={(e) => mudar('janelaSaidaMin', e.target.value)}
            />
          </div>
          <label className="ao-vivo">
            <input type="checkbox" checked={f.temDiaria} onChange={(e) => mudar('temDiaria', e.target.checked)} />
            Cobrar diária (teto a cada 24 h)
          </label>
          {f.temDiaria && (
            <div className="filtro">
              <label htmlFor="t-diaria">DIÁRIA (R$)</label>
              <input id="t-diaria" inputMode="decimal" value={f.diaria} onChange={(e) => mudar('diaria', e.target.value)} />
            </div>
          )}
        </fieldset>
        {retorno && <Aviso tipo={retorno.ok ? 'ok' : 'erro'}>{retorno.texto}</Aviso>}
        {admin && (
          <button type="submit" className="botao-pequeno botao-pequeno--primario" disabled={salvando}>
            {salvando ? 'SALVANDO…' : 'SALVAR NOVA TARIFA'}
          </button>
        )}
      </form>

      <section className="cartao-painel pilha">
        <h2 className="subtitulo-painel">QUANTO O CLIENTE PAGA</h2>
        <p className="texto-mini">Simulação com os valores do formulário.</p>
        {simulacao ? (
          <table className="tabela tabela--compacta">
            <thead>
              <tr>
                <th scope="col">PERMANÊNCIA</th>
                <th scope="col">VALOR</th>
              </tr>
            </thead>
            <tbody>
              {EXEMPLOS_MIN.map((min) => (
                <tr key={min}>
                  <td>{duracao(min * 60_000)}</td>
                  <td className="forte destaque">{reais(calcularValor(min * 60_000, simulacao))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Aviso>{proposta as string}</Aviso>
        )}
      </section>
    </div>
  );
}
