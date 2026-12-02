import { useEffect, useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react';

/** Roteador mínimo sobre a History API: o app tem poucas telas e não precisa de mais que isso. */
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((fn) => fn());
window.addEventListener('popstate', avisar);

function assinar(fn: () => void): () => void {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}

export function navegar(para: string, opcoes: { substituir?: boolean } = {}): void {
  if (para === location.pathname + location.search) return;
  if (opcoes.substituir) history.replaceState(null, '', para);
  else history.pushState(null, '', para);
  window.scrollTo(0, 0);
  avisar();
}

export function useCaminho(): string {
  return useSyncExternalStore(assinar, () => location.pathname);
}

export function useBusca(): URLSearchParams {
  const busca = useSyncExternalStore(assinar, () => location.search);
  return new URLSearchParams(busca);
}

type PropsLink = { para: string } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>;

export function Link({ para, onClick, ...resto }: PropsLink) {
  const aoClicar = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navegar(para);
  };
  return <a href={para} {...resto} onClick={aoClicar} />;
}

/** Troca de tela sem deixar a anterior no histórico. */
export function Redirecionar({ para }: { para: string }) {
  useEffect(() => navegar(para, { substituir: true }), [para]);
  return null;
}
