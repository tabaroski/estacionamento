import { api } from '../api';
import { Aviso, Carregando } from '../componentes/comuns';
import { useConsulta } from '../consulta';
import { dia, hora, reais } from '../formatos';
import type { Pagamento } from '../tipos';
import { Etiqueta, EtiquetaPagamento } from './etiquetas';

export function Pagamentos() {
  const consulta = useConsulta(() => api<{ pagamentos: Pagamento[] }>('/admin/pagamentos'), 3000);
  const lista = consulta.dados?.pagamentos ?? [];
  const aprovados = lista.filter((p) => p.status === 'APROVADO');
  const total = aprovados.reduce((soma, p) => soma + p.valorCentavos, 0);

  return (
    <>
      {consulta.erro && <Aviso>{consulta.erro}</Aviso>}
      {!consulta.carregado ? (
        <Carregando />
      ) : (
        <div className="tabela-moldura">
          <table className="tabela">
            <thead>
              <tr>
                <th scope="col">QUANDO</th>
                <th scope="col">CLIENTE</th>
                <th scope="col">MÉTODO</th>
                <th scope="col">VALOR</th>
                <th scope="col">SITUAÇÃO</th>
                <th scope="col">DETALHE</th>
              </tr>
            </thead>
            <tbody>
              {lista.length === 0 ? (
                <tr>
                  <td colSpan={6} className="vazio">
                    Nenhum pagamento ainda.
                  </td>
                </tr>
              ) : (
                lista.map((p) => {
                  const d = dia(p.criadoEm);
                  return (
                    <tr key={p.id}>
                      <td>
                        {hora(p.criadoEm)}
                        {d !== 'Hoje' && <span className="texto-mini bloco">{d}</span>}
                      </td>
                      <td>
                        <span className="pilha pilha--2">
                          <span className="forte">{p.usuario?.nome ?? '—'}</span>
                          <span className="texto-mini">{p.usuario?.email}</span>
                        </span>
                      </td>
                      <td>
                        {p.metodo === 'PIX' ? 'Pix' : `Cartão •••• ${p.cartaoFinal ?? ''}`}
                        {p.demonstracao && (
                          <>
                            {' '}
                            <Etiqueta tom="neutro">DEMO</Etiqueta>
                          </>
                        )}
                      </td>
                      <td className="forte">{reais(p.valorCentavos)}</td>
                      <td>
                        <EtiquetaPagamento status={p.status} />
                      </td>
                      <td className="texto-13 texto-suave">{p.erro ?? ''}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
      <p className="texto-mini">
        {aprovados.length} aprovado{aprovados.length === 1 ? '' : 's'} nesta lista, somando {reais(total)} · últimos 100
        pagamentos
      </p>
    </>
  );
}
