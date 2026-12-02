import { useState, type FormEvent } from 'react';
import { mensagemDeErro } from '../api';
import { Aviso, Campo, TopoVoltar } from '../componentes/comuns';
import { mascararCelular, mascararCpf } from '../formatos';
import { useLogin } from '../login';
import { Link, navegar } from '../rotas';

export function Cadastro() {
  const { cadastrar } = useLogin();
  const [dados, definirDados] = useState({ nome: '', email: '', celular: '', cpf: '', senha: '' });
  const [aceite, definirAceite] = useState(false);
  const [erro, definirErro] = useState<string | null>(null);
  const [enviando, definirEnviando] = useState(false);

  const mudar = (campo: keyof typeof dados, valor: string) => definirDados((d) => ({ ...d, [campo]: valor }));

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    definirErro(null);
    if (dados.senha.length < 8) return definirErro('A senha precisa de pelo menos 8 caracteres.');
    if (!aceite) return definirErro('Para criar a conta, aceite a política de privacidade.');
    definirEnviando(true);
    try {
      await cadastrar({
        ...dados,
        celular: dados.celular.replace(/\D/g, ''),
        cpf: dados.cpf.replace(/\D/g, ''),
      });
      navegar('/', { substituir: true });
    } catch (err) {
      definirErro(mensagemDeErro(err));
      definirEnviando(false);
    }
  };

  return (
    <main className="tela">
      <TopoVoltar titulo="CRIAR CONTA" voltar="/entrar" />

      <form className="formulario formulario--compacto" onSubmit={enviar} noValidate>
        <Campo
          rotulo="NOME COMPLETO"
          id="nome"
          autoComplete="name"
          placeholder="Como no seu documento"
          value={dados.nome}
          onChange={(e) => mudar('nome', e.target.value)}
        />
        <Campo
          rotulo="E-MAIL"
          id="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="voce@email.com"
          value={dados.email}
          onChange={(e) => mudar('email', e.target.value)}
        />
        <div className="grade-2">
          <Campo
            rotulo="CELULAR"
            id="celular"
            type="tel"
            autoComplete="tel-national"
            placeholder="(DDD) 90000-0000"
            value={dados.celular}
            onChange={(e) => mudar('celular', mascararCelular(e.target.value))}
          />
          <Campo
            rotulo="CPF"
            id="cpf"
            inputMode="numeric"
            placeholder="000.000.000-00"
            value={dados.cpf}
            onChange={(e) => mudar('cpf', mascararCpf(e.target.value))}
          />
        </div>
        <Campo
          rotulo="SENHA"
          id="senha"
          type="password"
          autoComplete="new-password"
          placeholder="Mínimo de 8 caracteres"
          value={dados.senha}
          onChange={(e) => mudar('senha', e.target.value)}
        />
        <p className="texto-pequeno">O CPF vai como documento do pagador no Pix e no cartão.</p>
        <div className="aceite">
          <input id="aceite" type="checkbox" checked={aceite} onChange={(e) => definirAceite(e.target.checked)} />
          <label htmlFor="aceite">
            Li e aceito a{' '}
            <Link para="/privacidade" className="link-forte">
              política de privacidade
            </Link>
          </label>
        </div>
        {erro && <Aviso>{erro}</Aviso>}
        <button type="submit" className="botao botao--primario" disabled={enviando}>
          {enviando ? 'CRIANDO…' : 'CRIAR CONTA'}
        </button>
      </form>
    </main>
  );
}
