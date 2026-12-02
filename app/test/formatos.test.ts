import { describe, expect, it } from 'vitest';
import {
  calcularValor,
  cronometro,
  descreverFracoes,
  duracao,
  fracoes,
  mascararCartao,
  mascararCelular,
  mascararCpf,
  mascararValidade,
  reais,
  regressiva,
} from '../src/formatos';
import type { Tarifa } from '../src/tipos';

const MIN = 60_000;
const tarifa: Tarifa = {
  id: 't',
  fracaoMin: 30,
  valorFracaoCentavos: 800,
  toleranciaMin: 0,
  teto24hCentavos: null,
  janelaSaidaMin: 15,
  vigenteDesde: '2026-01-01T00:00:00Z',
};

describe('valor (igual ao backend)', () => {
  it('cobra cada meia hora iniciada, sem tolerância', () => {
    expect(calcularValor(1 * MIN, tarifa)).toBe(800);
    expect(calcularValor(30 * MIN, tarifa)).toBe(800);
    expect(calcularValor(30 * MIN + 1000, tarifa)).toBe(1600);
    expect(calcularValor(60 * MIN, tarifa)).toBe(1600);
    expect(calcularValor(61 * MIN, tarifa)).toBe(2400);
    expect(calcularValor(72 * MIN, tarifa)).toBe(2400);
    expect(fracoes(72 * MIN, tarifa)).toBe(3);
  });

  it('respeita tolerância e diária', () => {
    const t = { ...tarifa, toleranciaMin: 10, teto24hCentavos: 4000 };
    expect(calcularValor(9 * MIN, t)).toBe(0);
    expect(calcularValor(11 * MIN, t)).toBe(800);
    expect(calcularValor(10 * 60 * MIN, t)).toBe(4000);
    expect(calcularValor(25 * 60 * MIN, t)).toBe(4000 + 1600);
  });
});

describe('formatos', () => {
  it('formata reais', () => {
    expect(reais(2400)).toBe('R$ 24,00');
    expect(reais(123456)).toBe('R$ 1.234,56');
  });

  it('formata tempos', () => {
    expect(cronometro(72 * MIN + 5000)).toEqual({ horasMinutos: '01:12', segundos: '05' });
    expect(duracao(72 * MIN)).toBe('1 h 12 min');
    expect(duracao(25 * MIN)).toBe('25 min');
    expect(duracao(120 * MIN)).toBe('2 h');
    expect(duracao(20_000)).toBe('menos de 1 min');
    expect(regressiva(14 * MIN + 58_000)).toBe('14:58');
    expect(descreverFracoes(3, 30)).toBe('3 meias horas');
    expect(descreverFracoes(1, 60)).toBe('1 hora');
  });

  it('aplica máscaras de digitação', () => {
    expect(mascararCpf('52998224725')).toBe('529.982.247-25');
    expect(mascararCpf('5299')).toBe('529.9');
    expect(mascararCelular('41999990000')).toBe('(41) 99999-0000');
    expect(mascararCelular('4133334444')).toBe('(41) 3333-4444');
    expect(mascararCartao('4111111111111111')).toBe('4111 1111 1111 1111');
    expect(mascararValidade('1229')).toBe('12/29');
  });
});
