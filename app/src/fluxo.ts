import type { Sessao } from './tipos';

/** Tela certa para a situação da sessão. */
export function destino(s: Sessao | null): string {
  if (!s) return '/';
  if (s.status === 'ATIVA') return '/sessao';
  if (s.status === 'PAGA') return '/pago';
  if (s.status === 'AGUARDANDO_PAGAMENTO') {
    return s.pagamentoPendente?.metodo === 'PIX' ? `/pix/${s.pagamentoPendente.id}` : '/pagamento';
  }
  return '/';
}

export function permitido(caminho: string, s: Sessao | null): boolean {
  if (caminho === '/historico') return true;
  if (!s) return caminho === '/' || caminho === '/ate-logo';
  if (s.status === 'ATIVA') return caminho === '/sessao';
  if (s.status === 'PAGA') return caminho === '/pago';
  if (s.status === 'AGUARDANDO_PAGAMENTO') {
    return caminho === '/pagamento' || caminho === '/cartao' || /^\/pix\/[\w-]+$/.test(caminho);
  }
  return false;
}
