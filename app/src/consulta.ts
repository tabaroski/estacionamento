import { useCallback, useEffect, useRef, useState } from 'react';
import { mensagemDeErro } from './api';

/**
 * Busca dados e repete a cada `intervaloMs` (null = só uma vez).
 * Com a aba escondida não consulta; ao voltar, atualiza na hora.
 * Um erro passageiro não apaga o último dado bom.
 */
export function useConsulta<T>(buscar: () => Promise<T>, intervaloMs: number | null, chave = '') {
  const [dados, definirDados] = useState<T | null>(null);
  const [erro, definirErro] = useState<string | null>(null);
  const [carregado, definirCarregado] = useState(false);
  const [versao, definirVersao] = useState(0);
  const buscarRef = useRef(buscar);
  buscarRef.current = buscar;
  const carregadoRef = useRef(false);

  useEffect(() => {
    let vivo = true;
    let emVoo = false;
    let temporizador: ReturnType<typeof setTimeout> | undefined;

    const agendar = () => {
      if (vivo && intervaloMs) temporizador = setTimeout(rodar, intervaloMs);
    };
    const rodar = async () => {
      if (emVoo) return;
      if (document.hidden && carregadoRef.current) return agendar();
      emVoo = true;
      try {
        const d = await buscarRef.current();
        if (!vivo) return;
        definirDados(d);
        definirErro(null);
      } catch (e) {
        if (vivo) definirErro(mensagemDeErro(e));
      } finally {
        emVoo = false;
        if (vivo) {
          carregadoRef.current = true;
          definirCarregado(true);
          agendar();
        }
      }
    };
    const aoVoltar = () => {
      if (document.visibilityState !== 'visible' || emVoo) return;
      clearTimeout(temporizador);
      void rodar();
    };

    void rodar();
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      vivo = false;
      clearTimeout(temporizador);
      document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, [intervaloMs, versao, chave]);

  const recarregar = useCallback(() => definirVersao((v) => v + 1), []);
  return { dados, erro, carregado, recarregar, definirDados };
}
