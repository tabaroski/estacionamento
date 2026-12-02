import { useState } from 'react';
import { api, mensagemDeErro } from '../api';
import { Aviso, Carregando } from '../componentes/comuns';
import { useConsulta } from '../consulta';
import { dia, mascararCelular } from '../formatos';
import { useLogin } from '../login';
import type { Papel, Usuario } from '../tipos';
import { Etiqueta } from './etiquetas';

const PAPEIS: { valor: Papel; nome: string }[] = [
  { valor: 'cliente', nome: 'Cliente' },
  { valor: 'operador', nome: 'Operador' },
  { valor: 'admin', nome: 'Administrador' },
];

export function Usuarios() {
  const { usuario: eu } = useLogin();
  const consulta = useConsulta(() => api<{ usuarios: Usuario[] }>('/admin/usuarios'), null);
  const [erro, definirErro] = useState<string | null>(null);
  const [salvando, definirSalvando] = useState<string | null>(null);
  const lista = consulta.dados?.usuarios ?? [];

  const alterar = async (u: Usuario, mudanca: { papel?: Papel; ativo?: boolean }) => {
    definirErro(null);
    definirSalvando(u.id);
    try {
      const r = await api<{ usuario: Usuario }>(`/admin/usuarios/${u.id}`, { metodo: 'PATCH', corpo: mudanca });
      consulta.definirDados({ usuarios: lista.map((x) => (x.id === u.id ? r.usuario : x)) });
    } catch (e) {
      definirErro(mensagemDeErro(e));
    } finally {
      definirSalvando(null);
    }
  };

  if (!consulta.carregado) return <Carregando />;

  return (
    <>
      {(erro ?? consulta.erro) && <Aviso>{erro ?? consulta.erro}</Aviso>}
      <div className="tabela-moldura">
        <table className="tabela">
          <thead>
            <tr>
              <th scope="col">NOME</th>
              <th scope="col">CONTATO</th>
              <th scope="col">CPF</th>
              <th scope="col">DESDE</th>
              <th scope="col">PAPEL</th>
              <th scope="col">ACESSO</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((u) => {
              const souEu = u.id === eu?.id;
              const ocupado = salvando === u.id;
              return (
                <tr key={u.id} className={u.ativo ? '' : 'linha-inativa'}>
                  <td className="forte">
                    {u.nome}
                    {souEu && <span className="texto-mini"> (você)</span>}
                  </td>
                  <td>
                    <span className="pilha pilha--2">
                      <span>{u.email}</span>
                      <span className="texto-mini">{u.celular ? mascararCelular(u.celular) : ''}</span>
                    </span>
                  </td>
                  <td>{u.cpf ?? <span className="apagado">—</span>}</td>
                  <td>{dia(u.criadoEm)}</td>
                  <td>
                    <select
                      aria-label={`Papel de ${u.nome}`}
                      value={u.papel}
                      disabled={souEu || ocupado}
                      onChange={(e) => alterar(u, { papel: e.target.value as Papel })}
                    >
                      {PAPEIS.map((p) => (
                        <option key={p.valor} value={p.valor}>
                          {p.nome}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <span className="linha-icone">
                      <Etiqueta tom={u.ativo ? 'ok' : 'erro'}>{u.ativo ? 'ATIVO' : 'BLOQUEADO'}</Etiqueta>
                      {!souEu && (
                        <button
                          type="button"
                          className="botao-texto"
                          disabled={ocupado}
                          onClick={() => alterar(u, { ativo: !u.ativo })}
                        >
                          {u.ativo ? 'Bloquear' : 'Liberar'}
                        </button>
                      )}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="texto-mini">
        {lista.length} usuário{lista.length === 1 ? '' : 's'} · bloquear tira o acesso na hora, em todos os aparelhos
      </p>
    </>
  );
}
