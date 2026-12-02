import type { InputHTMLAttributes, ReactNode } from 'react';
import { linkWhatsApp } from '../contato';
import { nomeEstado, valorSemMoeda } from '../formatos';
import { Link, navegar } from '../rotas';
import type { Portao } from '../tipos';
import { IconeAlerta, IconeConta, IconeConversa, IconeVoltar } from './icones';

/** Cabeçalho das telas principais: marca à esquerda, conta à direita. */
export function Topo() {
  return (
    <header className="topo">
      <Link para="/" className="marca" aria-label="AV Estacionamento, início">
        <img src="/logo-av-simbolo.png" alt="" width={42} height={41} />
        <span className="marca-texto">
          <span className="marca-av">AV</span>
          <span className="marca-nome">ESTACIONAMENTO</span>
        </span>
      </Link>
      <Link para="/historico" className="botao-redondo" aria-label="Minha conta e histórico">
        <IconeConta />
      </Link>
    </header>
  );
}

/** Cabeçalho com botão de voltar e título. */
export function TopoVoltar({ titulo, voltar }: { titulo: string; voltar: string | (() => void) }) {
  const aoVoltar = () => (typeof voltar === 'string' ? navegar(voltar) : voltar());
  return (
    <header className="topo-voltar">
      <button type="button" className="botao-redondo" aria-label="Voltar" onClick={aoVoltar}>
        <IconeVoltar />
      </button>
      <h1 className="titulo">{titulo}</h1>
    </header>
  );
}

/** Valor em reais com o "R$" menor, como nas placas. */
export function Valor({ centavos, className = '' }: { centavos: number; className?: string }) {
  return (
    <span className={`valor ${className}`}>
      <span className="valor-moeda">R$ </span>
      {valorSemMoeda(centavos)}
    </span>
  );
}

export function Aviso({ children, tipo = 'erro' }: { children: ReactNode; tipo?: 'erro' | 'info' | 'ok' }) {
  return (
    <div className={`aviso aviso--${tipo}`} role={tipo === 'erro' ? 'alert' : 'status'}>
      {tipo === 'erro' && <IconeAlerta />}
      <div>{children}</div>
    </div>
  );
}

export function SeloDemo({ children = 'DEMONSTRAÇÃO' }: { children?: ReactNode }) {
  return <span className="selo-demo">{children}</span>;
}

/** Tela inteira escura com o anel girando: "Abrindo o portão…" */
export function Sobreposicao({ titulo, texto }: { titulo: string; texto?: string }) {
  return (
    <div className="sobreposicao" role="status" aria-live="assertive">
      <span className="anel" aria-hidden="true" />
      <span className="sobreposicao-titulo">{titulo}</span>
      {texto && <span className="sobreposicao-texto">{texto}</span>}
    </div>
  );
}

export function BotaoContato({ texto = 'Falar com o estacionamento', mensagem }: { texto?: string; mensagem?: string }) {
  return (
    <a className="botao botao--discreto" href={linkWhatsApp(mensagem)} target="_blank" rel="noreferrer">
      <IconeConversa />
      {texto}
    </a>
  );
}

/** "● Online" em verde ou "● Offline" em vermelho. */
export function SituacaoPortao({ portao, comEstado = false }: { portao: Portao | null; comEstado?: boolean }) {
  if (!portao) return <span className="situacao situacao--neutra">Verificando…</span>;
  return (
    <span className={`situacao ${portao.online ? 'situacao--online' : 'situacao--offline'}`}>
      <span className="ponto" aria-hidden="true" />
      {portao.online ? 'Online' : 'Offline'}
      {comEstado && <span className="situacao-estado"> · portão {nomeEstado[portao.estado].toLowerCase()}</span>}
    </span>
  );
}

export function Campo({
  rotulo,
  id,
  dica,
  ...props
}: { rotulo: string; id: string; dica?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <input id={id} {...props} />
      {dica && <span className="campo-dica">{dica}</span>}
    </div>
  );
}

export function Carregando({ texto = 'Carregando…' }: { texto?: string }) {
  return (
    <div className="carregando" role="status">
      <span className="anel anel--pequeno" aria-hidden="true" />
      {texto}
    </div>
  );
}

export function FaixaSlogan() {
  return <div className="faixa-slogan">COM SEGURO • CONFIANÇA • COMODIDADE</div>;
}
