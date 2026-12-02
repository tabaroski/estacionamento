import type { Usuario } from '../usuarios/usuarios.js';
import type { Acao } from './contrato.js';

export type Permissao = { ok: true } | { ok: false; motivo: string };

/**
 * Quem pode acionar o portão.
 * - Entrada e saída de uma sessão (já validadas pelo serviço de sessões): qualquer usuário ativo.
 * - Comando manual: operador e admin sempre; cliente só fecha, e só durante uma sessão.
 */
export function avaliarPermissao(
  usuario: Pick<Usuario, 'papel' | 'ativo'>,
  acao: Acao,
  contexto: { temSessaoAtiva: boolean; viaSessao?: boolean },
): Permissao {
  if (!usuario.ativo) return { ok: false, motivo: 'usuário desativado' };
  if (contexto.viaSessao) return { ok: true };
  if (usuario.papel === 'admin' || usuario.papel === 'operador') return { ok: true };
  if (acao === 'FECHAR') {
    return contexto.temSessaoAtiva
      ? { ok: true }
      : { ok: false, motivo: 'o cliente só fecha o portão durante uma sessão' };
  }
  return { ok: false, motivo: 'o cliente abre o portão pelas opções de entrar e sair' };
}
