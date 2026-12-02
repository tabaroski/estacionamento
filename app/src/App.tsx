import { Carregando } from './componentes/comuns';
import { ehEquipe, useLogin } from './login';
import { Painel } from './painel/Painel';
import { Redirecionar, useCaminho } from './rotas';
import { Cadastro } from './telas/Cadastro';
import { FluxoCliente } from './telas/FluxoCliente';
import { Login } from './telas/Login';
import { Privacidade } from './telas/Privacidade';

export function App() {
  const { usuario, carregando } = useLogin();
  const caminho = useCaminho();

  if (carregando) {
    return (
      <main className="tela tela--centro">
        <Carregando />
      </main>
    );
  }

  if (caminho === '/privacidade') return <Privacidade />;

  if (!usuario) {
    if (caminho === '/cadastro') return <Cadastro />;
    if (caminho !== '/entrar') return <Redirecionar para="/entrar" />;
    return <Login />;
  }

  if (caminho === '/entrar' || caminho === '/cadastro') {
    return <Redirecionar para={ehEquipe(usuario) ? '/painel' : '/'} />;
  }

  if (caminho === '/painel' || caminho.startsWith('/painel/')) {
    if (!ehEquipe(usuario)) return <Redirecionar para="/" />;
    return <Painel caminho={caminho} />;
  }

  return <FluxoCliente caminho={caminho} />;
}
