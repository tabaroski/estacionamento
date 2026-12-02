import type { EstadoPortao, Tarifa } from './tipos';

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** 2400 → "R$ 24,00" */
export const reais = (centavos: number): string => moeda.format(centavos / 100).replace(/ /g, ' ');

/** 2400 → "24,00" (para mostrar com o "R$" menor ao lado) */
export const valorSemMoeda = (centavos: number): string =>
  (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** Duração para o cronômetro: 4.320.000 ms → "01:12" e os segundos à parte. */
export function cronometro(ms: number): { horasMinutos: string; segundos: string } {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  return { horasMinutos: `${doisDigitos(h)}:${doisDigitos(m)}`, segundos: doisDigitos(total % 60) };
}

/** Duração por extenso: "1 h 12 min", "25 min", "menos de 1 min". */
export function duracao(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return 'menos de 1 min';
  const h = Math.floor(min / 60);
  const resto = min % 60;
  if (h === 0) return `${min} min`;
  return resto === 0 ? `${h} h` : `${h} h ${doisDigitos(resto)} min`;
}

/** Contagem regressiva: 898.000 ms → "14:58" */
export function regressiva(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${doisDigitos(Math.floor(total / 60))}:${doisDigitos(total % 60)}`;
}

const formatoHora = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});
const formatoHoraSegundos = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'America/Sao_Paulo',
});
const formatoDia = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'America/Sao_Paulo',
});

export const hora = (iso: string): string => formatoHora.format(new Date(iso));
export const horaComSegundos = (iso: string): string => formatoHoraSegundos.format(new Date(iso));

/** "Hoje", "Ontem" ou "20/11". */
export function dia(iso: string, agora = new Date()): string {
  const d = formatoDia.format(new Date(iso));
  if (d === formatoDia.format(agora)) return 'Hoje';
  if (d === formatoDia.format(new Date(agora.getTime() - 86_400_000))) return 'Ontem';
  return d;
}

/** Mesma conta do backend: cada fração iniciada é cobrada inteira. */
export function calcularValor(duracaoMs: number, t: Tarifa): number {
  const MIN = 60_000;
  if (duracaoMs <= t.toleranciaMin * MIN) return 0;
  const porFracao = (ms: number) => Math.max(1, Math.ceil(ms / (t.fracaoMin * MIN))) * t.valorFracaoCentavos;
  if (t.teto24hCentavos === null) return porFracao(duracaoMs);
  const DIA = 24 * 60 * MIN;
  const dias = Math.floor(duracaoMs / DIA);
  const resto = duracaoMs - dias * DIA;
  return dias * t.teto24hCentavos + (resto > 0 ? Math.min(t.teto24hCentavos, porFracao(resto)) : 0);
}

export function fracoes(duracaoMs: number, t: Tarifa): number {
  if (duracaoMs <= t.toleranciaMin * 60_000) return 0;
  return Math.max(1, Math.ceil(duracaoMs / (t.fracaoMin * 60_000)));
}

/** "meia hora", "1 hora" ou "20 min", para falar da fração da tarifa. */
export function nomeFracao(fracaoMin: number): string {
  if (fracaoMin === 30) return 'meia hora';
  if (fracaoMin === 60) return '1 hora';
  if (fracaoMin % 60 === 0) return `${fracaoMin / 60} horas`;
  return `${fracaoMin} min`;
}

/** "3 meias horas", "1 hora", "2 frações de 20 min" */
export function descreverFracoes(n: number, fracaoMin: number): string {
  if (fracaoMin === 30) return n === 1 ? '1 meia hora' : `${n} meias horas`;
  if (fracaoMin === 60) return n === 1 ? '1 hora' : `${n} horas`;
  return n === 1 ? `1 fração de ${fracaoMin} min` : `${n} frações de ${fracaoMin} min`;
}

export const nomeEstado: Record<EstadoPortao, string> = {
  ABERTO: 'ABERTO',
  FECHADO: 'FECHADO',
  PARCIAL: 'EM MOVIMENTO',
  INDEFINIDO: 'SEM LEITURA',
};

export const primeiroNome = (nome: string): string => nome.trim().split(/\s+/)[0] ?? nome;

/** Máscaras de digitação. */
export function mascararCpf(texto: string): string {
  const d = texto.replace(/\D/g, '').slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
}

export function mascararCelular(texto: string): string {
  const d = texto.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function mascararCartao(texto: string): string {
  return texto
    .replace(/\D/g, '')
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function mascararValidade(texto: string): string {
  const d = texto.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
}
