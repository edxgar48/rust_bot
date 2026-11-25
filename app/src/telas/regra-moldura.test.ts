// Regra Moldura e miolo (9.7), lógica sem tela: estado, faixa pedida ao gerador e percentual
// histórico conferido contra cálculo independente, com o historico.json REAL da fixture.
import { describe, expect, it } from 'vitest';
import { lerFixtureTexto } from '../../testes/servidor-falso';
import type { ConcursoHistorico } from '../dados/tipos';
import { MOLDURA } from '../fechamento';
import { textos } from '../lib/textos';
import {
  REGRA_MOLDURA_PADRAO,
  descricaoDaRegra,
  faixasDaRegra,
  percentualHistorico,
  sanearRegra,
} from './regra-moldura';

const historico = (
  JSON.parse(lerFixtureTexto('lotofacil/historico.json')) as {
    concursos: ConcursoHistorico[];
  }
).concursos;

// Cálculo independente: a moldura escrita à mão (borda do volante 5x5), contagem por concurso.
const BORDA = new Set([1, 2, 3, 4, 5, 6, 10, 11, 15, 16, 20, 21, 22, 23, 24, 25]);
function dentroDaFaixa(minimo: number, maximo: number): number {
  let dentro = 0;
  for (const [, , dezenas] of historico) {
    let k = 0;
    for (const d of dezenas) if (BORDA.has(d)) k++;
    if (k >= minimo && k <= maximo) dentro++;
  }
  return dentro;
}

describe('percentualHistorico', () => {
  it('a fixture é o histórico real, com muitos concursos', () => {
    expect(historico.length).toBeGreaterThan(3000);
    expect([...BORDA].sort((a, b) => a - b)).toEqual([...MOLDURA]);
  });

  it('9 a 10 da moldura confere com a contagem independente', () => {
    const p = percentualHistorico(historico, 9, 10)!;
    expect(p.totalConcursos).toBe(historico.length);
    expect(p.dentro).toBe(dentroDaFaixa(9, 10));
    expect(p.dentro).toBeGreaterThan(0);
    expect(p.dentro).toBeLessThan(p.totalConcursos);
  });

  it('várias faixas conferem, inclusive mínimo = máximo, faixa aberta e faixa que cobre tudo', () => {
    for (const [min, max] of [
      [10, 10],
      [8, 11],
      [0, 15],
      [11, 15],
      [0, 5],
      [3, 3],
    ] as const) {
      expect(percentualHistorico(historico, min, max)!.dentro).toBe(dentroDaFaixa(min, max));
    }
    expect(percentualHistorico(historico, 0, 15)!.dentro).toBe(historico.length);
  });

  it('faixas que particionam 0..15 somam todos os concursos', () => {
    const soma =
      percentualHistorico(historico, 0, 8)!.dentro +
      percentualHistorico(historico, 9, 10)!.dentro +
      percentualHistorico(historico, 11, 15)!.dentro;
    expect(soma).toBe(historico.length);
  });

  it('mínimo maior que o máximo: nenhum concurso; sem concursos: null (nada a mostrar)', () => {
    expect(percentualHistorico(historico, 11, 9)!.dentro).toBe(0);
    expect(percentualHistorico([], 9, 10)).toBeNull();
  });

  it('um histórico pequeno, conferido à mão', () => {
    const pequeno: ConcursoHistorico[] = [
      [1, '2020-01-01', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 17]], // moldura: 1-6,10,11 = 8
      [2, '2020-01-02', [1, 2, 3, 4, 5, 6, 10, 11, 15, 16, 7, 8, 9, 12, 13]], // 10
      [3, '2020-01-03', [7, 8, 9, 12, 13, 14, 17, 18, 19, 1, 2, 3, 4, 5, 6]], // 6
      [4, '2020-01-04', [1, 2, 3, 4, 5, 6, 10, 11, 15, 7, 8, 9, 12, 13, 14]], // 9
    ];
    expect(percentualHistorico(pequeno, 9, 10)).toEqual({ totalConcursos: 4, dentro: 2 });
    expect(percentualHistorico(pequeno, 6, 8)).toEqual({ totalConcursos: 4, dentro: 2 });
  });
});

describe('regra: estado e pedido', () => {
  it('padrão desligado, 9 a 10 da moldura', () => {
    expect(REGRA_MOLDURA_PADRAO).toEqual({ ativa: false, minimo: 9, maximo: 10 });
  });

  it('saneia: inválido volta ao padrão; min > max é mantido', () => {
    expect(sanearRegra(undefined)).toEqual(REGRA_MOLDURA_PADRAO);
    expect(sanearRegra({ ativa: true, minimo: 1.5, maximo: 16 })).toEqual({
      ativa: true,
      minimo: 9,
      maximo: 10,
    });
    expect(sanearRegra({ ativa: true, minimo: 12, maximo: 8 })).toEqual({
      ativa: true,
      minimo: 12,
      maximo: 8,
    });
  });

  it('faixasDaRegra: vazio se desligada; ligada pede a moldura com mínimo e máximo', () => {
    expect(faixasDaRegra(REGRA_MOLDURA_PADRAO)).toEqual([]);
    expect(faixasDaRegra({ ativa: true, minimo: 9, maximo: 10 })).toEqual([
      { dezenas: [...MOLDURA], minimo: 9, maximo: 10 },
    ]);
  });

  it('descrição para a tela e o .txt, com o miolo espelhado', () => {
    expect(descricaoDaRegra({ ativa: true, minimo: 9, maximo: 10 })).toBe(
      'Moldura de 9 a 10 dezenas por jogo (miolo de 5 a 6)',
    );
    expect(textos.fechamento.saida.arquivo.regra('x')).toBe('regra: x');
  });
});
