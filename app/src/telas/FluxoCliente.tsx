import { useCallback, useState } from 'react';
import { api } from '../api';
import { Carregando } from '../componentes/comuns';
import { useConsulta } from '../consulta';
import { destino, permitido } from '../fluxo';
import { Redirecionar } from '../rotas';
import type { Portao, Sessao, Vagas } from '../tipos';
import { AteLogo } from './AteLogo';
import { Cartao } from './Cartao';
import { Historico } from './Historico';
import { Inicio } from './Inicio';
import { Pagamento } from './Pagamento';
import { Pago } from './Pago';
import { Pix } from './Pix';
import { SessaoAberta } from './SessaoAberta';

export interface EstadoCliente {
  sessao: Sessao | null;
  vagas: Vagas | null;
  portao: Portao | null;
  /** Falha na última consulta (o resto continua com o último dado bom). */
  erroConexao: string | null;
  /** Usa a sessão que uma ação acabou de devolver, sem esperar a próxima consulta. */
  definirSessao(s: Sessao | null): void;
  atualizar(): void;
}

const aberta = (s: Sessao | null): Sessao | null =>
  s && (s.status === 'ATIVA' || s.status === 'AGUARDANDO_PAGAMENTO' || s.status === 'PAGA') ? s : null;

/** Consulta a sessão e o portão a cada 3 s e mostra a tela que combina com a situação. */
export function FluxoCliente({ caminho }: { caminho: string }) {
  const consulta = useConsulta(async () => {
    const pedidoEm = performance.now();
    const [atual, p] = await Promise.all([
      api<{ sessao: Sessao | null; vagas: Vagas }>('/sessoes/atual'),
      api<{ portao: Portao; vagas: Vagas }>('/portao'),
    ]);
    return { sessao: atual.sessao, vagas: p.vagas, portao: p.portao, pedidoEm };
  }, 3000);

  // Resultado de uma ação: vale até chegar uma consulta feita depois dela.
  const [local, definirLocal] = useState<{ sessao: Sessao | null; em: number } | null>(null);
  const { recarregar } = consulta;
  const definirSessao = useCallback(
    (s: Sessao | null) => {
      definirLocal({ sessao: aberta(s), em: performance.now() });
      recarregar();
    },
    [recarregar],
  );

  const dados = consulta.dados;
  if (!dados) {
    if (consulta.erro && consulta.carregado) {
      return (
        <main className="tela tela--centro">
          <Carregando texto="Sem conexão com o servidor. Tentando de novo…" />
        </main>
      );
    }
    return (
      <main className="tela tela--centro">
        <Carregando />
      </main>
    );
  }

  const sessao = local && local.em > dados.pedidoEm ? local.sessao : dados.sessao;
  const estado: EstadoCliente = {
    sessao,
    vagas: dados.vagas,
    portao: dados.portao,
    erroConexao: consulta.erro,
    definirSessao,
    atualizar: recarregar,
  };

  if (!permitido(caminho, sessao)) return <Redirecionar para={destino(sessao)} />;

  if (caminho === '/historico') return <Historico estado={estado} />;
  if (caminho === '/ate-logo') return <AteLogo />;
  if (caminho === '/sessao' && sessao) return <SessaoAberta estado={estado} sessao={sessao} />;
  if (caminho === '/pagamento' && sessao) return <Pagamento estado={estado} sessao={sessao} />;
  if (caminho === '/cartao' && sessao) return <Cartao estado={estado} sessao={sessao} />;
  if (caminho.startsWith('/pix/') && sessao) return <Pix estado={estado} sessao={sessao} pagamentoId={caminho.slice(5)} />;
  if (caminho === '/pago' && sessao) return <Pago estado={estado} sessao={sessao} />;
  return <Inicio estado={estado} />;
}
