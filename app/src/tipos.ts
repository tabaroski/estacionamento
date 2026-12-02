export type Papel = 'cliente' | 'operador' | 'admin';

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  celular: string | null;
  cpf: string | null;
  papel: Papel;
  ativo: boolean;
  criadoEm: string;
}

export interface Tokens {
  acesso: string;
  renovacao: string;
  acessoExpiraEmSegundos: number;
}

export type EstadoPortao = 'ABERTO' | 'FECHADO' | 'PARCIAL' | 'INDEFINIDO';

export interface Portao {
  id: string;
  nome: string;
  estado: EstadoPortao;
  online: boolean;
  ultimoContatoEm: string | null;
  capacidadeVagas: number | null;
}

export interface Vagas {
  total: number;
  ocupadas: number;
  livres: number;
}

export interface Tarifa {
  id: string;
  fracaoMin: number;
  valorFracaoCentavos: number;
  toleranciaMin: number;
  teto24hCentavos: number | null;
  janelaSaidaMin: number;
  vigenteDesde: string;
}

export type StatusPagamento = 'PENDENTE' | 'APROVADO' | 'RECUSADO' | 'EXPIRADO' | 'CANCELADO';

export interface Pagamento {
  id: string;
  sessaoId: string;
  metodo: 'PIX' | 'CARTAO';
  valorCentavos: number;
  status: StatusPagamento;
  pixCopiaCola: string | null;
  expiraEm: string | null;
  cartaoFinal: string | null;
  erro: string | null;
  criadoEm: string;
  demonstracao: boolean;
  usuario?: { nome: string; email: string };
}

export type StatusSessao = 'ATIVA' | 'AGUARDANDO_PAGAMENTO' | 'PAGA' | 'ENCERRADA' | 'CANCELADA';

export interface Sessao {
  id: string;
  status: StatusSessao;
  entradaEm: string;
  saidaSolicitadaEm: string | null;
  pagoEm: string | null;
  liberadaAte: string | null;
  saidaEm: string | null;
  tempoMs: number;
  fracoes: number;
  valorAtualCentavos: number;
  valorPagoCentavos: number;
  valorDevidoCentavos: number;
  proximaFracaoEm: string | null;
  encerramento: string | null;
  observacao: string | null;
  usuario?: { nome: string; email: string };
  pagamentoPendente: Pagamento | null;
  pagamentoAprovado: Pagamento | null;
  tarifa: Tarifa;
}

export type StatusComando = 'PENDENTE' | 'EXECUTADO' | 'EXPIRADO' | 'RECUSADO' | 'SEM_RESPOSTA' | 'FALHOU';

export interface Comando {
  id: string;
  portaoId: string;
  sessaoId: string | null;
  usuario: { id: string; email: string | null; nome: string | null } | null;
  acao: 'ABRIR' | 'FECHAR';
  motivo: 'ENTRADA' | 'SAIDA' | 'MANUAL';
  origem: 'APP' | 'PAINEL' | 'SISTEMA';
  status: StatusComando;
  erro: string | null;
  enviadoEm: string;
  executadoEm: string | null;
  movimentouEm: string | null;
  estadoAntes: EstadoPortao | null;
  estadoDepois: EstadoPortao | null;
}

export interface ItemHistorico {
  id: string;
  entradaEm: string;
  saidaEm: string | null;
  tempoMs: number;
  valorPagoCentavos: number;
  metodos: string[];
  encerramento: string | null;
}

export interface Resumo {
  vagas: Vagas;
  entradasHoje: number;
  recebidoHojeCentavos: number;
  pagamentosHoje: number;
}
