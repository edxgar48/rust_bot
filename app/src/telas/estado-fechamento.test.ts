// Escolhas do formulário de Fechamento guardadas em memória entre as visitas à tela.
import { afterEach, describe, expect, it } from 'vitest';
import {
  guardarEstadoFechamento,
  lerEstadoFechamento,
  limparEstadoFechamento,
  type EstadoFechamento,
} from './estado-fechamento';

const faixa = (de: number, ate: number): number[] =>
  Array.from({ length: ate - de + 1 }, (_, i) => de + i);

const base: EstadoFechamento = {
  universo: faixa(1, 18),
  cobertura: '13',
  fixas: [1, 2],
  juntos: [[3, 4, 5]],
  limitados: [{ dezenas: [6, 7, 8], maximo: 2 }],
  regra: { ativa: true, minimo: 8, maximo: 11 },
  quantidadeSugestao: 19,
  sugestaoUsada: true,
};

afterEach(limparEstadoFechamento);

describe('estado do formulário de Fechamento', () => {
  it('começa sem nada guardado', () => {
    expect(lerEstadoFechamento()).toBeNull();
  });

  it('guarda e devolve as escolhas', () => {
    guardarEstadoFechamento(base);
    expect(lerEstadoFechamento()).toEqual(base);
  });

  it('devolve cópia: mexer no que foi lido não muda o guardado', () => {
    guardarEstadoFechamento(base);
    const lido = lerEstadoFechamento()!;
    (lido.universo as number[]).push(25);
    (lido.juntos[0] as number[]).push(9);
    expect(lerEstadoFechamento()).toEqual(base);
  });

  it('guarda cópia: mexer no objeto entregue depois não muda o guardado', () => {
    const entrada = { ...base, universo: [...base.universo], juntos: [[3, 4, 5]] };
    guardarEstadoFechamento(entrada);
    entrada.universo.push(25);
    entrada.juntos[0]!.push(9);
    expect(lerEstadoFechamento()).toEqual(base);
  });

  it('limpar esquece tudo', () => {
    guardarEstadoFechamento(base);
    limparEstadoFechamento();
    expect(lerEstadoFechamento()).toBeNull();
  });

  it('dezenas fora do universo ficam nas fixas e nos grupos (decisão do usuário 2026-11-25)', () => {
    guardarEstadoFechamento({
      ...base,
      universo: faixa(1, 16),
      fixas: [20, 1],
      juntos: [
        [3, 20],
        [24, 22, 23],
      ],
      limitados: [
        { dezenas: [21, 20], maximo: 1 },
        { dezenas: [6, 7, 22], maximo: 1 },
      ],
    });
    const lido = lerEstadoFechamento()!;
    expect(lido.universo).toEqual(faixa(1, 16));
    expect(lido.fixas).toEqual([1, 20]);
    expect(lido.juntos).toEqual([
      [3, 20],
      [22, 23, 24],
    ]);
    expect(lido.limitados).toEqual([
      { dezenas: [20, 21], maximo: 1 },
      { dezenas: [6, 7, 22], maximo: 1 },
    ]);
  });

  it('saneia o que não é dezena de 1 a 25, repetições e grupos pequenos demais', () => {
    guardarEstadoFechamento({
      ...base,
      fixas: [1, 1, 26, 0, 2.5],
      juntos: [
        [3, 3],
        [4, 26, 5],
      ],
      limitados: [
        { dezenas: [30], maximo: 1 },
        { dezenas: [6, 6, 7], maximo: -1 },
        { dezenas: [8, 8], maximo: 0 },
      ],
    });
    const lido = lerEstadoFechamento()!;
    expect(lido.fixas).toEqual([1]);
    expect(lido.juntos).toEqual([[4, 5]]);
    expect(lido.limitados).toEqual([{ dezenas: [8], maximo: 0 }]);
  });

  it('saneia valores impossíveis: cobertura, quantidade e universo grande demais', () => {
    guardarEstadoFechamento({
      ...base,
      universo: faixa(1, 25),
      cobertura: '99',
      quantidadeSugestao: 7,
    });
    const lido = lerEstadoFechamento()!;
    expect(lido.universo).toHaveLength(21);
    expect(lido.cobertura).toBe('14');
    expect(lido.quantidadeSugestao).toBe(18);
  });

  it('guarda a regra Moldura e miolo e devolve cópia', () => {
    guardarEstadoFechamento({ ...base, regra: { ativa: true, minimo: 7, maximo: 12 } });
    expect(lerEstadoFechamento()!.regra).toEqual({ ativa: true, minimo: 7, maximo: 12 });
  });

  it('saneia a regra: valores fora de 0 a 15 voltam ao padrão (9 a 10), desligada por padrão', () => {
    guardarEstadoFechamento({
      ...base,
      regra: { ativa: true, minimo: -1, maximo: 40 },
    });
    expect(lerEstadoFechamento()!.regra).toEqual({ ativa: true, minimo: 9, maximo: 10 });
    guardarEstadoFechamento({
      ...base,
      regra: undefined as unknown as EstadoFechamento['regra'],
    });
    expect(lerEstadoFechamento()!.regra).toEqual({ ativa: false, minimo: 9, maximo: 10 });
  });

  it('mantém min > max (a tela avisa; não é corrigido em silêncio)', () => {
    guardarEstadoFechamento({ ...base, regra: { ativa: true, minimo: 11, maximo: 9 } });
    expect(lerEstadoFechamento()!.regra).toEqual({ ativa: true, minimo: 11, maximo: 9 });
  });
});
