import { randomUUID } from 'node:crypto';

export interface Pagador {
  nome: string;
  email: string;
  cpf: string | null;
}

export interface ResultadoProvedor {
  provedorRef: string;
  status: 'PENDENTE' | 'APROVADO' | 'RECUSADO';
  pixCopiaCola?: string;
  expiraEm?: Date;
  erro?: string;
}

/**
 * Quem processa o dinheiro. Hoje só existe o de demonstração;
 * o Mercado Pago entra na etapa de pagamentos implementando esta mesma interface.
 */
export interface ProvedorPagamento {
  readonly nome: string;
  /** Só a demonstração permite aprovar um Pix sem pagamento de verdade. */
  readonly simulaAprovacao: boolean;
  criarPix(p: { pagamentoId: string; valorCentavos: number; descricao: string; pagador: Pagador }): Promise<ResultadoProvedor>;
  cobrarCartao(p: {
    pagamentoId: string;
    valorCentavos: number;
    descricao: string;
    pagador: Pagador;
    cartao: { token: string; final: string };
  }): Promise<ResultadoProvedor>;
}

/** Cartão de teste que a demonstração sempre recusa. */
export const FINAL_CARTAO_RECUSADO = '0002';

/**
 * Pagamentos de mentira para apresentar o fluxo. O Pix gerado é propositalmente
 * inválido (termina em DEMO): nenhum banco consegue pagá-lo.
 */
export function criarProvedorDemo(relogio: () => number = Date.now): ProvedorPagamento {
  return {
    nome: 'demo',
    simulaAprovacao: true,
    async criarPix({ pagamentoId, valorCentavos }) {
      const valor = (valorCentavos / 100).toFixed(2);
      return {
        provedorRef: `demo-pix-${randomUUID().slice(0, 8)}`,
        status: 'PENDENTE',
        pixCopiaCola:
          `00020101021226830014br.gov.bcb.pix2561demonstracao.av-estacionamento/pix/${pagamentoId}` +
          `52040000530398654${String(valor.length).padStart(2, '0')}${valor}5802BR5917AV ESTACIONAMENTO6008CURITIBA6304DEMO`,
        expiraEm: new Date(relogio() + 30 * 60_000),
      };
    },
    async cobrarCartao({ cartao }) {
      const ref = `demo-cartao-${randomUUID().slice(0, 8)}`;
      if (cartao.final === FINAL_CARTAO_RECUSADO) {
        return { provedorRef: ref, status: 'RECUSADO', erro: 'Cartão recusado pelo emissor' };
      }
      return { provedorRef: ref, status: 'APROVADO' };
    },
  };
}
