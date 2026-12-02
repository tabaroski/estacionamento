import type { ReactNode } from 'react';
import type { Sessao, StatusComando, StatusPagamento } from '../tipos';

type Tom = 'ok' | 'alerta' | 'neutro' | 'erro' | 'amarelo';

export function Etiqueta({ tom, children, title }: { tom: Tom; children: ReactNode; title?: string }) {
  return (
    <span className={`etiqueta etiqueta--${tom}`} title={title}>
      {children}
    </span>
  );
}

const COMANDO: Record<StatusComando, [Tom, string]> = {
  PENDENTE: ['amarelo', 'AGUARDANDO'],
  EXECUTADO: ['ok', 'EXECUTADO'],
  SEM_RESPOSTA: ['alerta', 'SEM RESPOSTA'],
  EXPIRADO: ['neutro', 'EXPIRADO'],
  RECUSADO: ['erro', 'RECUSADO'],
  FALHOU: ['erro', 'FALHOU'],
};

export function EtiquetaComando({ status, erro }: { status: StatusComando; erro?: string | null }) {
  const [tom, texto] = COMANDO[status];
  return (
    <Etiqueta tom={tom} title={erro ?? undefined}>
      {texto}
    </Etiqueta>
  );
}

const PAGAMENTO: Record<StatusPagamento, [Tom, string]> = {
  PENDENTE: ['amarelo', 'AGUARDANDO'],
  APROVADO: ['ok', 'APROVADO'],
  RECUSADO: ['erro', 'RECUSADO'],
  EXPIRADO: ['neutro', 'EXPIRADO'],
  CANCELADO: ['neutro', 'CANCELADO'],
};

export function EtiquetaPagamento({ status }: { status: StatusPagamento }) {
  const [tom, texto] = PAGAMENTO[status];
  return <Etiqueta tom={tom}>{texto}</Etiqueta>;
}

export function EtiquetaSessao({ sessao }: { sessao: Sessao }) {
  switch (sessao.status) {
    case 'ATIVA':
      return <Etiqueta tom="neutro">NO PÁTIO</Etiqueta>;
    case 'AGUARDANDO_PAGAMENTO':
      return <Etiqueta tom="amarelo">PAGANDO</Etiqueta>;
    case 'PAGA':
      return <Etiqueta tom="ok">PAGO · SAINDO</Etiqueta>;
    case 'CANCELADA':
      return <Etiqueta tom="alerta">PORTÃO NÃO ABRIU</Etiqueta>;
    case 'ENCERRADA':
      return sessao.encerramento === 'MANUAL' ? (
        <Etiqueta tom="neutro" title={sessao.observacao ?? undefined}>
          ENCERRADA NO PAINEL
        </Etiqueta>
      ) : (
        <Etiqueta tom="ok">SAIU</Etiqueta>
      );
  }
}
