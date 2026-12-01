// Apoio dos testes de volume de Meus jogos (tetos por loteria): jogos distintos em quantidade.
import type { Slug } from '../src/dados/tipos';
import { criarJogo, type JogoSalvo } from '../src/jogos/jogo';

/** As primeiras `quantidade` combinações de `k` números de `pool`, em ordem lexicográfica. */
export function combinacoesDe(pool: readonly number[], k: number, quantidade: number): number[][] {
  const n = pool.length;
  const saida: number[][] = [];
  const idx = Array.from({ length: k }, (_, i) => i);
  while (saida.length < quantidade) {
    saida.push(idx.map((i) => pool[i] as number));
    let i = k - 1;
    while (i >= 0 && idx[i] === n - k + i) i--;
    if (i < 0) break;
    idx[i] = (idx[i] as number) + 1;
    for (let j = i + 1; j < k; j++) idx[j] = (idx[j - 1] as number) + 1;
  }
  return saida;
}

export const faixa = (de: number, ate: number): number[] =>
  Array.from({ length: ate - de + 1 }, (_, i) => de + i);

/** Volante de cada loteria e quantas dezenas um jogo típico leva. */
export const VOLANTE: Record<Slug, { pool: number[]; dezenas: number }> = {
  lotofacil: { pool: faixa(1, 25), dezenas: 15 },
  megasena: { pool: faixa(1, 60), dezenas: 6 },
  quina: { pool: faixa(1, 80), dezenas: 5 },
  lotomania: { pool: faixa(0, 99), dezenas: 50 },
};

/**
 * `quantidade` jogos distintos de uma loteria. `deslocamento` pula as primeiras combinações,
 * para gerar um segundo conjunto que não repete o primeiro. Ids `<prefixo><n>`; o instante de
 * criação cresce 1 ms por jogo (ordem estável da lista).
 */
export function jogosDe(
  slug: Slug,
  quantidade: number,
  opcoes: {
    prefixo?: string;
    deslocamento?: number;
    nome?: (i: number) => string | null;
    conferidoAte?: number | null;
  } = {},
): JogoSalvo[] {
  const { prefixo = `${slug}-`, deslocamento = 0, nome = () => null, conferidoAte = 3000 } = opcoes;
  const { pool, dezenas } = VOLANTE[slug];
  const base = new Date('2026-12-01T12:00:00Z').getTime();
  return combinacoesDe(pool, dezenas, deslocamento + quantidade)
    .slice(deslocamento)
    .map((d, i) => {
      const c = criarJogo(
        { loteria: slug, dezenas: d, nome: nome(i), conferidoAte },
        `${prefixo}${deslocamento + i}`,
        new Date(base + i),
      );
      if (!c.ok) throw new Error(`jogo de teste inválido: ${c.motivo}`);
      return c.valor;
    });
}
