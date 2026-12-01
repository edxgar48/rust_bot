// Conferência do conjunto contra o histórico (9.5c): igual à da 6.2 jogo a jogo e conferida por
// um cálculo independente (interseção de conjuntos) sobre o histórico REAL da fixture.
import { describe, expect, it } from 'vitest';
import { lerFixtureTexto } from '../../testes/servidor-falso';
import type { ConcursoHistorico } from '../dados/tipos';
import { validarHistorico } from '../dados/validacao';
import { conferirJogo } from './conferir';
import {
  conferirConjunto,
  melhorDoJogo,
  resumirConjunto,
  type MelhorDoJogo,
} from './conferir-conjunto';

const historico = validarHistorico(
  JSON.parse(lerFixtureTexto('lotofacil/historico.json')),
  'lotofacil',
);
const concursos: readonly ConcursoHistorico[] = historico.concursos;

const faixa = (de: number, ate: number): number[] =>
  Array.from({ length: ate - de + 1 }, (_, i) => de + i);

const JOGOS: number[][] = [
  faixa(1, 15),
  faixa(11, 25),
  [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 2, 4].sort((a, b) => a - b),
  [2, 3, 5, 6, 8, 10, 12, 13, 15, 17, 18, 20, 21, 23, 24],
];

/** Independente: conjunto de cada sorteio e interseção, sem tabelas de presença. */
function melhorIndependente(jogo: readonly number[]): MelhorDoJogo {
  const meu = new Set(jogo);
  let acertos = -1;
  let concurso = 0;
  let vezes = 0;
  for (const c of concursos) {
    const n = c[2].filter((d) => meu.has(d)).length;
    if (n > acertos) {
      acertos = n;
      concurso = c[0];
      vezes = 1;
    } else if (n === acertos) {
      concurso = Math.max(concurso, c[0]);
      vezes++;
    }
  }
  return { acertos, concurso, vezes };
}

describe('melhorDoJogo', () => {
  it.each(JOGOS.map((j, i) => [i, j] as const))(
    'jogo %i: igual ao cálculo independente',
    (_i, j) => {
      expect(melhorDoJogo('lotofacil', j, concursos)).toEqual(melhorIndependente(j));
    },
  );

  it('usa a MESMA conferência da 6.2 (melhor, concurso mais recente e quantas vezes)', () => {
    for (const j of JOGOS) {
      const r = conferirJogo('lotofacil', j, concursos);
      const m = melhorDoJogo('lotofacil', j, concursos)!;
      expect(m).toEqual({
        acertos: r.melhor!.acertos,
        concurso: r.melhor!.concursos[0],
        vezes: r.melhor!.concursos.length,
      });
    }
  });

  it('histórico vazio: sem melhor resultado', () => {
    expect(melhorDoJogo('lotofacil', JOGOS[0]!, [])).toBeNull();
  });
});

describe('resumirConjunto', () => {
  it('conta jogos por melhor resultado, do maior para o menor, e acha o melhor do conjunto', () => {
    const r = resumirConjunto(
      [
        { acertos: 13, concurso: 10, vezes: 1 },
        { acertos: 14, concurso: 9, vezes: 2 },
        { acertos: 13, concurso: 8, vezes: 1 },
        { acertos: 14, concurso: 7, vezes: 1 },
        { acertos: 15, concurso: 6, vezes: 1 },
      ],
      3000,
    );
    expect(r.totalJogos).toBe(5);
    expect(r.totalConcursos).toBe(3000);
    expect(r.melhor).toEqual({ acertos: 15, jogos: 1 });
    expect(r.faixas).toEqual([
      { acertos: 15, jogos: 1 },
      { acertos: 14, jogos: 2 },
      { acertos: 13, jogos: 2 },
    ]);
  });

  it('sem concursos: melhor nulo e nenhuma faixa', () => {
    const r = resumirConjunto([null, null], 0);
    expect(r.melhor).toBeNull();
    expect(r.faixas).toEqual([]);
    expect(r.totalJogos).toBe(2);
  });
});

describe('conferirConjunto', () => {
  it('resumo do conjunto = cálculo independente jogo a jogo', async () => {
    const r = (await conferirConjunto('lotofacil', JOGOS, concursos))!;
    const esperado = JOGOS.map(melhorIndependente);
    expect(r.porJogo).toEqual(esperado);
    expect(r.totalConcursos).toBe(concursos.length);
    expect(r.melhor!.acertos).toBe(Math.max(...esperado.map((m) => m.acertos)));
    expect(r.faixas.reduce((s, f) => s + f.jogos, 0)).toBe(JOGOS.length);
  });

  it('o tamanho da fatia não muda o resultado e o progresso chega ao total', async () => {
    const base = await conferirConjunto('lotofacil', JOGOS, concursos, { fatia: 100 });
    const passos: number[] = [];
    const fino = await conferirConjunto('lotofacil', JOGOS, concursos, {
      fatia: 1,
      aoProgredir: (feitos, total) => {
        expect(total).toBe(JOGOS.length);
        passos.push(feitos);
      },
    });
    expect(fino).toEqual(base);
    expect(passos).toEqual([1, 2, 3, 4]);
  });

  it('o orçamento de tempo encerra a fatia (relógio simulado: 1 ms por jogo, fatias de 2 jogos)', async () => {
    let t = 0;
    const passos: number[] = [];
    const r = await conferirConjunto('lotofacil', JOGOS, concursos, {
      orcamentoMs: 2,
      agora: () => (t += 1),
      aoProgredir: (feitos) => passos.push(feitos),
    });
    // Cada leitura do relógio avança 1 ms: a fatia fecha quando passam 2 ms (sempre >= 1 jogo).
    expect(passos.length).toBeGreaterThan(1);
    expect(passos[passos.length - 1]).toBe(JOGOS.length);
    expect(r).toEqual(await conferirConjunto('lotofacil', JOGOS, concursos));
  });

  it('cancelado devolve null (nunca um resumo parcial)', async () => {
    let chamadas = 0;
    const r = await conferirConjunto('lotofacil', JOGOS, concursos, {
      fatia: 1,
      cancelado: () => ++chamadas > 2,
    });
    expect(r).toBeNull();
  });

  it('conjunto vazio: resumo vazio', async () => {
    const r = (await conferirConjunto('lotofacil', [], concursos))!;
    expect(r.totalJogos).toBe(0);
    expect(r.melhor).toBeNull();
  });
});
