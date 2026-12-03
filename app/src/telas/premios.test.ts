import { describe, expect, it } from 'vitest';
import type { ConcursoHistorico } from '../dados/tipos';
import { resumirPremiosDoConcurso } from './premios';

const SORTEIO = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
const CONCURSO: ConcursoHistorico = [100, '2020-01-01', SORTEIO];

/** Jogo de 15 dezenas da Lotofácil com exatamente `acertos` dezenas sorteadas. */
function jogoCom(id: string, acertos: number): { id: string; dezenas: number[] } {
  const dentro = SORTEIO.slice(0, acertos);
  const fora = [16, 17, 18, 19, 20, 21, 22, 23, 24, 25].slice(0, 15 - acertos);
  return { id, dezenas: [...dentro, ...fora] };
}

describe('resumirPremiosDoConcurso', () => {
  it('Lotofácil: faixas de 15 a 11, com total e jogos de cada uma', () => {
    const jogos = [
      jogoCom('a', 11),
      jogoCom('b', 13),
      jogoCom('c', 11),
      jogoCom('d', 15),
      jogoCom('e', 10),
      jogoCom('f', 5),
    ];
    const r = resumirPremiosDoConcurso('lotofacil', jogos, CONCURSO, 20);
    expect(r.concurso).toBe(100);
    expect(r.faixaMinima).toBe(11);
    expect(r.totalJogos).toBe(6);
    expect(r.totalPremiados).toBe(4);
    expect(r.faixas.map((f) => [f.acertos, f.total, [...f.jogoIds]])).toEqual([
      [15, 1, ['d']],
      [14, 0, []],
      [13, 1, ['b']],
      [12, 0, []],
      [11, 2, ['a', 'c']],
    ]);
  });

  it('jogo abaixo da faixa mínima não entra em nenhuma lista', () => {
    const r = resumirPremiosDoConcurso('lotofacil', [jogoCom('x', 10)], CONCURSO, 20);
    expect(r.totalPremiados).toBe(0);
    expect(r.faixas.flatMap((f) => [...f.jogoIds])).toEqual([]);
  });

  it('o limite corta a lista de cada faixa, não o total', () => {
    const jogos = ['a', 'b', 'c'].map((id) => jogoCom(id, 12));
    const r = resumirPremiosDoConcurso('lotofacil', jogos, CONCURSO, 2);
    const doze = r.faixas.find((f) => f.acertos === 12);
    expect(doze?.total).toBe(3);
    expect([...(doze?.jogoIds ?? [])]).toEqual(['a', 'b']);
  });

  it('sem jogos: tudo zerado', () => {
    const r = resumirPremiosDoConcurso('lotofacil', [], CONCURSO, 20);
    expect(r.totalJogos).toBe(0);
    expect(r.totalPremiados).toBe(0);
    expect(r.faixas).toHaveLength(5);
  });

  it('Quina: faixas de 5 a 2', () => {
    const concurso: ConcursoHistorico = [7, '2020-01-01', [1, 2, 3, 4, 5]];
    const r = resumirPremiosDoConcurso(
      'quina',
      [
        { id: 'q5', dezenas: [1, 2, 3, 4, 5] },
        { id: 'q2', dezenas: [1, 2, 60, 61, 62] },
        { id: 'q1', dezenas: [1, 60, 61, 62, 63] },
      ],
      concurso,
      20,
    );
    expect(r.faixas.map((f) => [f.acertos, f.total])).toEqual([
      [5, 1],
      [4, 0],
      [3, 0],
      [2, 1],
    ]);
  });
});
