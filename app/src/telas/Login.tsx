import { useState, type FormEvent } from 'react';
import { mensagemDeErro } from '../api';
import { Aviso, Campo, FaixaSlogan, SeloDemo } from '../componentes/comuns';
import { ehEquipe, useLogin } from '../login';
import { Link, navegar } from '../rotas';

export function Login() {
  const { entrar, info } = useLogin();
  const [email, definirEmail] = useState('');
  const [senha, definirSenha] = useState('');
  const [erro, definirErro] = useState<string | null>(null);
  const [enviando, definirEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    definirErro(null);
    definirEnviando(true);
    try {
      const usuario = await entrar(email, senha);
      navegar(ehEquipe(usuario) ? '/painel' : '/', { substituir: true });
    } catch (err) {
      definirErro(mensagemDeErro(err));
      definirEnviando(false);
    }
  };

  const preencher = (conta: string) => {
    definirEmail(conta);
    definirSenha('demo1234');
    definirErro(null);
  };

  return (
    <main className="tela tela--login">
      <div className="login-marca">
        <img src="/logo-av.png" alt="AV Estacionamento" width={270} height={115} />
        <p className="texto-suave centro">Entre, estacione e pague pelo celular.</p>
      </div>

      <form className="formulario" onSubmit={enviar} noValidate>
        <Campo
          rotulo="E-MAIL"
          id="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="voce@email.com"
          value={email}
          onChange={(e) => definirEmail(e.target.value)}
          required
        />
        <Campo
          rotulo="SENHA"
          id="senha"
          type="password"
          autoComplete="current-password"
          placeholder="Sua senha"
          value={senha}
          onChange={(e) => definirSenha(e.target.value)}
          required
        />
        {erro && <Aviso>{erro}</Aviso>}
        <button type="submit" className="botao botao--primario" disabled={enviando || !email || !senha}>
          {enviando ? 'ENTRANDO…' : 'ENTRAR'}
        </button>
      </form>

      <p className="texto-suave centro">
        Não tem conta?{' '}
        <Link para="/cadastro" className="link-forte">
          Criar conta
        </Link>
      </p>

      {info?.demo && (
        <div className="caixa-demo">
          <SeloDemo />
          <p>Contas de teste (senha demo1234):</p>
          <div className="caixa-demo-botoes">
            <button type="button" className="botao-texto" onClick={() => preencher('cliente@demo.test')}>
              Cliente
            </button>
            <button type="button" className="botao-texto" onClick={() => preencher('operador@demo.test')}>
              Operador
            </button>
          </div>
        </div>
      )}

      <div className="espaco" />
      <FaixaSlogan />
    </main>
  );
}
