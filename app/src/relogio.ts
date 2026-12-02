import { useEffect, useState } from 'react';

/**
 * Diferença entre o relógio do servidor e o do celular, estimada a cada resposta da API.
 * Assim o cronômetro e as contagens regressivas ficam certos mesmo com o relógio do celular errado.
 */
let desvioMs = 0;
let temAmostra = false;

/** Usa o cabeçalho x-agora (milissegundos); sem ele, o Date (resolução de 1 s). */
export function registrarHoraDoServidor(cabecalhos: Headers): void {
  const preciso = Number(cabecalhos.get('x-agora'));
  const servidor = preciso > 0 ? preciso : Date.parse(cabecalhos.get('date') ?? '');
  if (!Number.isFinite(servidor)) return;
  // A resposta leva um tempo para chegar, o que só diminui a amostra: o maior desvio visto é o mais próximo do real.
  // Uma amostra bem menor indica que o relógio do celular foi acertado: recomeça.
  const amostra = servidor - Date.now();
  if (!temAmostra || amostra > desvioMs || desvioMs - amostra > 5000) desvioMs = amostra;
  temAmostra = true;
}

export const agoraServidor = (): number => Date.now() + desvioMs;

/** Re-renderiza a cada `intervaloMs` e devolve a hora do servidor (em ms). */
export function useAgora(intervaloMs = 1000): number {
  const [agora, definir] = useState(agoraServidor);
  useEffect(() => {
    const id = setInterval(() => definir(agoraServidor()), intervaloMs);
    return () => clearInterval(id);
  }, [intervaloMs]);
  return agora;
}
