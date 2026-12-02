import { useState, type FormEvent } from 'react';
import { api, ErroApi, mensagemDeErro } from '../api';
import { Aviso, Campo, SeloDemo, Sobreposicao, TopoVoltar, Valor } from '../componentes/comuns';
import { IconeCadeado } from '../componentes/icones';
import { mascararCartao, mascararCpf, mascararValidade, reais } from '../formatos';
import { useLogin } from '../login';
import { navegar } from '../rotas';
import { luhnValido, validadeOk } from '../validacao';
import type { Pagamento, Sessao } from '../tipos';
import type { EstadoCliente } from './FluxoCliente';

function codigoAleatorio(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const CARTOES_TESTE = { aprovado: '4111 1111 1111 1111', recusado: '4000 0000 0000 0002' };

export function Cartao({ estado, sessao }: { estado: EstadoCliente; sessao: Sessao }) {
  const { info, usuario } = useLogin();
  const demo = info?.pagamentos === 'demo';
  const [numero, definirNumero] = useState('');
  const [validade, definirValidade] = useState('');
  const [cvv, definirCvv] = useState('');
  const [titular, definirTitular] = useState('');
  const [cpf, definirCpf] = useState('');
  const [erro, definirErro] = useState<string | null>(null);
  const [enviando, definirEnviando] = useState(false);
  const valor = sessao.valorDevidoCentavos;

  const preencherTeste = (tipo: keyof typeof CARTOES_TESTE) => {
    const daqui1Ano = new Date();
    definirNumero(CARTOES_TESTE[tipo]);
    definirValidade(`12/${String((daqui1Ano.getFullYear() + 1) % 100).padStart(2, '0')}`);
    definirCvv('123');
    definirTitular(usuario?.nome.toUpperCase() ?? 'CLIENTE TESTE');
    definirErro(null);
  };

  const pagar = async (e: FormEvent) => {
    e.preventDefault();
    definirErro(null);
    const digitos = numero.replace(/\D/g, '');
    if (!luhnValido(digitos)) return definirErro('Confira o número do cartão.');
    if (!validadeOk(validade)) return definirErro('Confira a validade (MM/AA).');
    if (!/^\d{3,4}$/.test(cvv)) return definirErro('O CVV tem 3 ou 4 dígitos, no verso do cartão.');
    if (titular.trim().length < 3) return definirErro('Escreva o nome como está no cartão.');
    if (cpf && cpf.replace(/\D/g, '').length !== 11) return definirErro('Confira o CPF do titular.');

    definirEnviando(true);
    try {
      // Na demonstração, um código aleatório faz o papel do token do Mercado Pago:
      // o número do cartão não sai do celular. Vão só o código e os 4 últimos dígitos.
      const r = await api<{ pagamento: Pagamento; sessao: Sessao }>(`/sessoes/${sessao.id}/pagamentos`, {
        metodo: 'POST',
        corpo: { metodo: 'CARTAO', cartao: { token: `demo-${codigoAleatorio()}`, final: digitos.slice(-4) } },
      });
      estado.definirSessao(r.sessao);
      navegar('/pago', { substituir: true });
    } catch (err) {
      if (err instanceof ErroApi && err.status === 402) {
        definirErro(`${err.message}. Tente outro cartão ou pague com Pix.`);
        const s = (err.corpo as { sessao?: Sessao } | null)?.sessao;
        if (s) estado.definirSessao(s);
      } else {
        definirErro(mensagemDeErro(err));
      }
      definirEnviando(false);
    }
  };

  return (
    <main className="tela">
      <TopoVoltar titulo="CARTÃO DE CRÉDITO" voltar="/pagamento" />

      <div className="linha-valor">
        <Valor centavos={valor} className="valor--total destaque" />
        <span className="texto-13 texto-suave">À vista</span>
      </div>

      <form className="pilha" onSubmit={pagar} noValidate>
        <section aria-label="Dados do cartão" className="cartao formulario formulario--compacto">
          <span className="linha-icone rotulo-formulario">
            <IconeCadeado />
            {demo ? 'FORMULÁRIO DE DEMONSTRAÇÃO' : 'FORMULÁRIO SEGURO DO MERCADO PAGO'}
          </span>
          <Campo
            rotulo="NÚMERO DO CARTÃO"
            id="numero"
            inputMode="numeric"
            autoComplete="cc-number"
            placeholder="0000 0000 0000 0000"
            value={numero}
            onChange={(e) => definirNumero(mascararCartao(e.target.value))}
          />
          <div className="grade-2">
            <Campo
              rotulo="VALIDADE"
              id="validade"
              inputMode="numeric"
              autoComplete="cc-exp"
              placeholder="MM/AA"
              value={validade}
              onChange={(e) => definirValidade(mascararValidade(e.target.value))}
            />
            <Campo
              rotulo="CVV"
              id="cvv"
              inputMode="numeric"
              autoComplete="cc-csc"
              placeholder="123"
              maxLength={4}
              value={cvv}
              onChange={(e) => definirCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
          </div>
          <Campo
            rotulo="NOME DO TITULAR"
            id="titular"
            autoComplete="cc-name"
            placeholder="Como está no cartão"
            value={titular}
            onChange={(e) => definirTitular(e.target.value)}
          />
          <Campo
            rotulo="CPF DO TITULAR"
            id="cpf-titular"
            inputMode="numeric"
            placeholder="000.000.000-00"
            value={cpf}
            onChange={(e) => definirCpf(mascararCpf(e.target.value))}
          />
        </section>

        {demo ? (
          <div className="caixa-demo">
            <SeloDemo />
            <p>
              Nada é cobrado e o número do cartão não sai do seu celular. Na versão final, este formulário é do Mercado
              Pago. Cartão terminado em 0002 simula uma recusa.
            </p>
            <div className="caixa-demo-botoes">
              <button type="button" className="botao-texto" onClick={() => preencherTeste('aprovado')}>
                Usar cartão de teste
              </button>
              <button type="button" className="botao-texto" onClick={() => preencherTeste('recusado')}>
                Testar recusa
              </button>
            </div>
          </div>
        ) : (
          <p className="texto-pequeno">
            Os dados do cartão vão direto para o Mercado Pago. Nosso servidor recebe só um código de uso único.
          </p>
        )}

        {erro && <Aviso>{erro}</Aviso>}

        <button type="submit" className="botao botao--primario" disabled={enviando}>
          PAGAR {reais(valor)}
        </button>
      </form>

      {enviando && <Sobreposicao titulo="PROCESSANDO…" texto="Falando com a operadora do cartão." />}
    </main>
  );
}
