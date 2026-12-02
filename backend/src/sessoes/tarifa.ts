import type { Db } from '../db/db.js';

export interface Tarifa {
  id: string;
  fracao_min: number;
  valor_fracao_centavos: number;
  tolerancia_min: number;
  teto_24h_centavos: number | null;
  janela_saida_min: number;
  vigente_desde: Date;
}

const MIN = 60_000;
const DIA_MS = 24 * 60 * MIN;

/**
 * Valor de uma permanência, em centavos.
 * Cada fração iniciada é cobrada inteira (30 min e 1 s = 2 meias horas).
 * Dentro da tolerância, não cobra. Com teto, cada 24 h completas custam o teto
 * e o restante é cobrado por fração, limitado ao teto.
 */
export function calcularValor(duracaoMs: number, t: Tarifa): number {
  if (duracaoMs <= t.tolerancia_min * MIN) return 0;
  const porFracao = (ms: number) => Math.max(1, Math.ceil(ms / (t.fracao_min * MIN))) * t.valor_fracao_centavos;
  if (t.teto_24h_centavos === null) return porFracao(duracaoMs);
  const dias = Math.floor(duracaoMs / DIA_MS);
  const resto = duracaoMs - dias * DIA_MS;
  return dias * t.teto_24h_centavos + (resto > 0 ? Math.min(t.teto_24h_centavos, porFracao(resto)) : 0);
}

/** Quantas frações já estão sendo cobradas. */
export function fracoesCobradas(duracaoMs: number, t: Tarifa): number {
  if (duracaoMs <= t.tolerancia_min * MIN) return 0;
  return Math.max(1, Math.ceil(duracaoMs / (t.fracao_min * MIN)));
}

/** Daqui a quantos ms começa a próxima fração (o valor sobe). */
export function msAteProximaFracao(duracaoMs: number, t: Tarifa): number {
  const fracaoMs = t.fracao_min * MIN;
  if (duracaoMs <= t.tolerancia_min * MIN) return t.tolerancia_min * MIN - duracaoMs + 1;
  const n = Math.max(1, Math.ceil(duracaoMs / fracaoMs));
  return n * fracaoMs - duracaoMs + 1;
}

const COLUNAS = 'id, fracao_min, valor_fracao_centavos, tolerancia_min, teto_24h_centavos, janela_saida_min, vigente_desde';

export async function tarifaVigente(db: Db): Promise<Tarifa> {
  const [t] = await db.query<Tarifa>(`SELECT ${COLUNAS} FROM tarifas ORDER BY vigente_desde DESC, id LIMIT 1`);
  if (!t) throw new Error('Nenhuma tarifa cadastrada');
  return t;
}

export async function tarifaPorId(db: Db, id: string): Promise<Tarifa> {
  const [t] = await db.query<Tarifa>(`SELECT ${COLUNAS} FROM tarifas WHERE id = $1`, [id]);
  if (!t) throw new Error(`Tarifa ${id} não encontrada`);
  return t;
}

export function tarifaPublica(t: Tarifa) {
  return {
    id: t.id,
    fracaoMin: t.fracao_min,
    valorFracaoCentavos: t.valor_fracao_centavos,
    toleranciaMin: t.tolerancia_min,
    teto24hCentavos: t.teto_24h_centavos,
    janelaSaidaMin: t.janela_saida_min,
    vigenteDesde: t.vigente_desde.toISOString(),
  };
}
