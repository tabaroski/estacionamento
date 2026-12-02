import { describe, expect, it } from 'vitest';
import { destino, permitido } from '../src/fluxo';
import { lerReais, luhnValido, validadeOk } from '../src/validacao';
import type { Pagamento, Sessao } from '../src/tipos';

const sessao = (status: Sessao['status'], pendente: Partial<Pagamento> | null = null) =>
  ({ id: 's1', status, pagamentoPendente: pendente }) as Sessao;

describe('qual tela mostrar', () => {
  it('leva cada situação para a sua tela', () => {
    expect(destino(null)).toBe('/');
    expect(destino(sessao('ATIVA'))).toBe('/sessao');
    expect(destino(sessao('AGUARDANDO_PAGAMENTO'))).toBe('/pagamento');
    expect(destino(sessao('AGUARDANDO_PAGAMENTO', { id: 'p1', metodo: 'PIX' }))).toBe('/pix/p1');
    expect(destino(sessao('PAGA'))).toBe('/pago');
  });

  it('não deixa abrir uma tela que não combina com a sessão', () => {
    expect(permitido('/', null)).toBe(true);
    expect(permitido('/sessao', null)).toBe(false);
    expect(permitido('/historico', sessao('ATIVA'))).toBe(true);
    expect(permitido('/', sessao('ATIVA'))).toBe(false);
    expect(permitido('/cartao', sessao('AGUARDANDO_PAGAMENTO'))).toBe(true);
    expect(permitido('/pix/abc-123', sessao('AGUARDANDO_PAGAMENTO'))).toBe(true);
    expect(permitido('/pago', sessao('AGUARDANDO_PAGAMENTO'))).toBe(false);
    expect(permitido('/ate-logo', null)).toBe(true);
  });
});

describe('cartão de demonstração', () => {
  it('confere o dígito verificador', () => {
    expect(luhnValido('4111111111111111')).toBe(true);
    expect(luhnValido('4000000000000002')).toBe(true);
    expect(luhnValido('4111111111111112')).toBe(false);
    expect(luhnValido('1234')).toBe(false);
  });

  it('confere a validade', () => {
    const hoje = new Date(2026, 11, 2);
    expect(validadeOk('12/26', hoje)).toBe(true);
    expect(validadeOk('11/26', hoje)).toBe(false);
    expect(validadeOk('13/27', hoje)).toBe(false);
    expect(validadeOk('01/30', hoje)).toBe(true);
  });
});

describe('valores digitados no painel', () => {
  it('lê reais no formato brasileiro', () => {
    expect(lerReais('8,00')).toBe(800);
    expect(lerReais('8')).toBe(800);
    expect(lerReais('R$ 1.234,50')).toBe(123450);
    expect(lerReais('')).toBe(null);
    expect(lerReais('abc')).toBe(null);
  });
});
