import { registrarHoraDoServidor } from './relogio';
import type { Tokens } from './tipos';

export class ErroApi extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
    readonly corpo: unknown,
  ) {
    super(mensagem);
  }
}

const CHAVE = 'av.tokens';

/** Tokens de login no aparelho. */
export const tokens = {
  ler(): Tokens | null {
    try {
      return JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Tokens | null;
    } catch {
      return null;
    }
  },
  gravar(t: Tokens | null): void {
    try {
      if (t) localStorage.setItem(CHAVE, JSON.stringify(t));
      else localStorage.removeItem(CHAVE);
    } catch {
      // Navegador sem armazenamento (modo privado restrito): o login vale só nesta aba.
    }
  },
};

let aoPerderLogin: (() => void) | null = null;
export function quandoPerderLogin(fn: () => void): void {
  aoPerderLogin = fn;
}

let renovando: Promise<boolean> | null = null;

/** Troca o token de renovação por um par novo. Várias chamadas ao mesmo tempo esperam a mesma troca. */
function renovar(): Promise<boolean> {
  const t = tokens.ler();
  if (!t) return Promise.resolve(false);
  renovando ??= fetch('/api/auth/renovar', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ renovacao: t.renovacao }),
  })
    .then(async (r) => {
      if (!r.ok) {
        tokens.gravar(null);
        return false;
      }
      const corpo = (await r.json()) as { tokens: Tokens };
      tokens.gravar(corpo.tokens);
      return true;
    })
    .catch(() => false)
    .finally(() => {
      renovando = null;
    });
  return renovando;
}

function requisitar(caminho: string, metodo: string, corpo: unknown, comLogin: boolean): Promise<Response> {
  const t = comLogin ? tokens.ler() : null;
  const cabecalhos: Record<string, string> = {};
  if (corpo !== undefined) cabecalhos['content-type'] = 'application/json';
  if (t) cabecalhos.authorization = `Bearer ${t.acesso}`;
  return fetch(`/api${caminho}`, {
    method: metodo,
    headers: cabecalhos,
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
}

/** Chama a API. Renova o login uma vez se o token de acesso tiver vencido. */
export async function api<T>(
  caminho: string,
  opcoes: { metodo?: string; corpo?: unknown; semLogin?: boolean } = {},
): Promise<T> {
  const metodo = opcoes.metodo ?? 'GET';
  const comLogin = !opcoes.semLogin;
  let r: Response;
  try {
    r = await requisitar(caminho, metodo, opcoes.corpo, comLogin);
    if (r.status === 401 && comLogin && (await renovar())) {
      r = await requisitar(caminho, metodo, opcoes.corpo, comLogin);
    }
  } catch {
    throw new ErroApi(0, 'Sem conexão com o servidor. Confira a internet e tente de novo.', null);
  }
  registrarHoraDoServidor(r.headers);
  const texto = await r.text();
  let corpo: unknown = null;
  try {
    corpo = texto ? JSON.parse(texto) : null;
  } catch {
    corpo = texto;
  }
  if (!r.ok) {
    if (r.status === 401 && comLogin) {
      tokens.gravar(null);
      aoPerderLogin?.();
    }
    throw new ErroApi(r.status, mensagemDoCorpo(corpo, r.status), corpo);
  }
  return corpo as T;
}

/** "Dados inválidos" vira o primeiro problema apontado pela API (ex.: "CPF inválido"). */
function mensagemDoCorpo(corpo: unknown, status: number): string {
  const c = corpo as { erro?: string; detalhes?: { campo?: string; problema?: string }[] } | null;
  const problema = Array.isArray(c?.detalhes) ? c.detalhes[0]?.problema : undefined;
  if (problema) return problema.charAt(0).toUpperCase() + problema.slice(1);
  if (c?.erro) return c.erro;
  if (status === 429) return 'Muitas tentativas. Espere um pouco e tente de novo.';
  if (status >= 500) return 'O servidor não respondeu direito. Tente de novo em instantes.';
  return `Erro ${status}`;
}

/** Baixa um arquivo autenticado (ex.: CSV do log). */
export async function baixar(caminho: string, nomeArquivo: string): Promise<void> {
  const t = tokens.ler();
  const r = await fetch(`/api${caminho}`, { headers: t ? { authorization: `Bearer ${t.acesso}` } : {} });
  if (!r.ok) throw new ErroApi(r.status, 'Não foi possível baixar o arquivo', null);
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const mensagemDeErro = (e: unknown): string =>
  e instanceof ErroApi ? e.message : 'Algo deu errado. Tente de novo.';
