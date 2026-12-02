import { useEffect, useState, type ComponentType } from 'react';
import { api, ErroApi, mensagemDeErro } from '../api';
import { SeloDemo, SituacaoPortao } from '../componentes/comuns';
import { useConsulta } from '../consulta';
import { nomeEstado } from '../formatos';
import { useLogin } from '../login';
import { Link, navegar, Redirecionar } from '../rotas';
import type { Comando, Portao, Vagas } from '../tipos';
import { Comandos } from './Comandos';
import { Pagamentos } from './Pagamentos';
import { Sessoes } from './Sessoes';
import { TarifaPainel } from './TarifaPainel';
import { Usuarios } from './Usuarios';

interface Pagina {
  caminho: string;
  nome: string;
  titulo: string;
  descricao: string;
  Componente: ComponentType;
  soAdmin?: boolean;
}

const PAGINAS: Pagina[] = [
  {
    caminho: '/painel',
    nome: 'Sessões',
    titulo: 'SESSÕES',
    descricao: 'Quem está no pátio agora e o movimento do dia.',
    Componente: Sessoes,
  },
  {
    caminho: '/painel/comandos',
    nome: 'Comandos',
    titulo: 'LOG DE COMANDOS',
    descricao: 'Cada comando enviado ao portão, com a hora do pedido, da execução e do movimento.',
    Componente: Comandos,
  },
  {
    caminho: '/painel/pagamentos',
    nome: 'Pagamentos',
    titulo: 'PAGAMENTOS',
    descricao: 'Pix e cartão, do mais recente para o mais antigo.',
    Componente: Pagamentos,
  },
  {
    caminho: '/painel/tarifa',
    nome: 'Tarifa',
    titulo: 'TARIFA',
    descricao: 'Preço por fração de tempo. Uma tarifa nova vale para as próximas entradas.',
    Componente: TarifaPainel,
  },
  {
    caminho: '/painel/usuarios',
    nome: 'Usuários',
    titulo: 'USUÁRIOS',
    descricao: 'Clientes e equipe. Mude o papel ou bloqueie o acesso de alguém.',
    Componente: Usuarios,
    soAdmin: true,
  },
];

export function Painel({ caminho }: { caminho: string }) {
  const { usuario, sair, info } = useLogin();
  const admin = usuario?.papel === 'admin';
  const pagina = PAGINAS.find((p) => p.caminho === caminho.replace(/\/$/, ''));
  if (!pagina || (pagina.soAdmin && !admin)) return <Redirecionar para="/painel" />;

  const sairDaConta = async () => {
    await sair();
    navegar('/entrar', { substituir: true });
  };

  return (
    <main className="painel">
      <div className="painel-grade">
        <nav aria-label="Menu do painel" className="painel-nav">
          <img src="/logo-av.png" alt="AV Estacionamento" className="painel-logo" width={190} height={81} />
          <span className="rotulo painel-nav-rotulo">PAINEL</span>
          {PAGINAS.filter((p) => !p.soAdmin || admin).map((p) => (
            <Link key={p.caminho} para={p.caminho} aria-current={p === pagina ? 'page' : undefined}>
              {p.nome}
            </Link>
          ))}
          <div className="painel-nav-conta">
            <span className="texto-13 forte">{usuario?.nome}</span>
            <span className="texto-mini">{usuario?.papel === 'admin' ? 'Administrador' : 'Operador'}</span>
            <Link para="/" className="texto-13">
              Abrir app do cliente
            </Link>
            <button type="button" className="botao-texto" onClick={sairDaConta}>
              Sair
            </button>
          </div>
        </nav>

        <section className="painel-conteudo">
          <div className="painel-cabecalho">
            <div className="pilha pilha--4">
              <h1 className="painel-titulo">{pagina.titulo}</h1>
              <p className="texto-suave texto-14">{pagina.descricao}</p>
            </div>
            <ControlePortao />
          </div>
          {info?.demo && (
            <div className="faixa-demo">
              <SeloDemo />
              <span>Modo demonstração: o portão (ESP32) e os pagamentos são simulados neste computador.</span>
            </div>
          )}
          <pagina.Componente />
        </section>
      </div>
    </main>
  );
}

const TEXTO_RESULTADO: Record<string, string> = {
  EXECUTADO: 'Comando executado pelo portão.',
  SEM_RESPOSTA: 'O portão não respondeu.',
  EXPIRADO: 'O comando chegou atrasado e foi descartado pelo portão.',
  RECUSADO: 'Comando recusado.',
  FALHOU: 'Falha ao enviar o comando.',
};

/** Situação do portão e os botões de abrir e fechar, no topo de todas as páginas do painel. */
function ControlePortao() {
  const consulta = useConsulta(() => api<{ portao: Portao; vagas: Vagas }>('/portao'), 2000);
  const portao = consulta.dados?.portao ?? null;
  const [enviando, definirEnviando] = useState<'ABRIR' | 'FECHAR' | null>(null);
  const [retorno, definirRetorno] = useState<{ ok: boolean; texto: string } | null>(null);

  useEffect(() => {
    if (!retorno) return;
    const id = setTimeout(() => definirRetorno(null), 5000);
    return () => clearTimeout(id);
  }, [retorno]);

  const comandar = async (acao: 'ABRIR' | 'FECHAR') => {
    definirEnviando(acao);
    definirRetorno(null);
    try {
      await api<{ comando: Comando }>('/comandos', { metodo: 'POST', corpo: { acao, origem: 'PAINEL' } });
      definirRetorno({ ok: true, texto: TEXTO_RESULTADO.EXECUTADO! });
    } catch (e) {
      const status = e instanceof ErroApi ? (e.corpo as { comando?: Comando } | null)?.comando?.status : undefined;
      definirRetorno({ ok: false, texto: (status && TEXTO_RESULTADO[status]) || mensagemDeErro(e) });
    } finally {
      definirEnviando(null);
      consulta.recarregar();
    }
  };

  return (
    <div className="controle-portao">
      <div className="controle-portao-linha">
        <span className="chip-portao">
          <SituacaoPortao portao={portao} />
          {portao && <span className="texto-suave">· {nomeEstado[portao.estado].toLowerCase()}</span>}
        </span>
        <button
          type="button"
          className="botao-pequeno botao-pequeno--primario"
          onClick={() => comandar('ABRIR')}
          disabled={enviando !== null || !portao?.online}
        >
          {enviando === 'ABRIR' ? 'ABRINDO…' : 'ABRIR PORTÃO'}
        </button>
        <button
          type="button"
          className="botao-pequeno botao-pequeno--contorno"
          onClick={() => comandar('FECHAR')}
          disabled={enviando !== null || !portao?.online}
        >
          {enviando === 'FECHAR' ? 'FECHANDO…' : 'FECHAR PORTÃO'}
        </button>
      </div>
      {retorno && (
        <span className={`retorno ${retorno.ok ? 'retorno--ok' : 'retorno--erro'}`} role="status">
          {retorno.texto}
        </span>
      )}
    </div>
  );
}
