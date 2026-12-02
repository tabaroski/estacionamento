import { TopoVoltar } from '../componentes/comuns';
import { navegar } from '../rotas';

/** Resumo da política de privacidade. O texto final deve ser revisado com o cliente antes de publicar. */
export function Privacidade() {
  const voltar = () => (history.length > 1 ? history.back() : navegar('/'));
  return (
    <main className="tela">
      <TopoVoltar titulo="PRIVACIDADE" voltar={voltar} />
      <section className="texto-corrido">
        <p className="texto-suave">Resumo em linguagem simples. Versão de rascunho, a revisar antes do lançamento.</p>
        <h2>O que guardamos</h2>
        <p>Nome, e-mail, celular e CPF, os horários de entrada e saída, os valores pagos e cada comando enviado ao portão.</p>
        <h2>Para quê</h2>
        <p>
          Para você entrar na sua conta, calcular o valor pelo tempo, identificar o pagador no Pix e no cartão, e para o
          estacionamento resolver dúvidas sobre um acesso.
        </p>
        <h2>Cartão</h2>
        <p>
          O número do cartão nunca passa pelo nosso servidor: ele vai direto para o processador de pagamento, que devolve só
          um código de uso único e os 4 últimos dígitos.
        </p>
        <h2>Com quem compartilhamos</h2>
        <p>Só com o processador de pagamento, para cobrar. Não vendemos nem cedemos seus dados.</p>
        <h2>Seus direitos</h2>
        <p>Você pode pedir uma cópia dos seus dados ou a exclusão da conta pelo WhatsApp do estacionamento.</p>
      </section>
    </main>
  );
}
