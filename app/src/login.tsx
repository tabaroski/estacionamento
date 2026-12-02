import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, quandoPerderLogin, tokens } from './api';
import type { Tokens, Usuario } from './tipos';

export interface InfoServidor {
  ok: boolean;
  mqtt: boolean;
  pagamentos: string;
  demo: boolean;
}

export interface DadosCadastro {
  nome: string;
  email: string;
  celular: string;
  cpf: string;
  senha: string;
}

interface ContextoLogin {
  usuario: Usuario | null;
  carregando: boolean;
  info: InfoServidor | null;
  entrar(email: string, senha: string): Promise<Usuario>;
  cadastrar(dados: DadosCadastro): Promise<Usuario>;
  sair(): Promise<void>;
}

const Contexto = createContext<ContextoLogin | null>(null);

export const ehEquipe = (u: Usuario | null): boolean => u?.papel === 'operador' || u?.papel === 'admin';

export function ProvedorLogin({ children }: { children: ReactNode }) {
  const [usuario, definirUsuario] = useState<Usuario | null>(null);
  const [carregando, definirCarregando] = useState(true);
  const [info, definirInfo] = useState<InfoServidor | null>(null);

  useEffect(() => {
    quandoPerderLogin(() => definirUsuario(null));
    api<InfoServidor>('/saude', { semLogin: true })
      .then(definirInfo)
      .catch(() => definirInfo(null));
    if (!tokens.ler()) {
      definirCarregando(false);
      return;
    }
    api<{ usuario: Usuario }>('/me')
      .then((r) => definirUsuario(r.usuario))
      .catch(() => definirUsuario(null))
      .finally(() => definirCarregando(false));
  }, []);

  const entrar = useCallback(async (email: string, senha: string) => {
    const r = await api<{ usuario: Usuario; tokens: Tokens }>('/auth/login', {
      metodo: 'POST',
      corpo: { email, senha },
      semLogin: true,
    });
    tokens.gravar(r.tokens);
    definirUsuario(r.usuario);
    return r.usuario;
  }, []);

  const cadastrar = useCallback(async (dados: DadosCadastro) => {
    const r = await api<{ usuario: Usuario; tokens: Tokens }>('/auth/cadastro', {
      metodo: 'POST',
      corpo: dados,
      semLogin: true,
    });
    tokens.gravar(r.tokens);
    definirUsuario(r.usuario);
    return r.usuario;
  }, []);

  const sair = useCallback(async () => {
    const t = tokens.ler();
    tokens.gravar(null);
    definirUsuario(null);
    if (t) {
      await api('/auth/sair', { metodo: 'POST', corpo: { renovacao: t.renovacao }, semLogin: true }).catch(() => {});
    }
  }, []);

  const valor = useMemo(
    () => ({ usuario, carregando, info, entrar, cadastrar, sair }),
    [usuario, carregando, info, entrar, cadastrar, sair],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useLogin(): ContextoLogin {
  const c = useContext(Contexto);
  if (!c) throw new Error('useLogin fora do ProvedorLogin');
  return c;
}
