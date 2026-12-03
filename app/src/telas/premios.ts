// Resumo de premiação dos jogos salvos contra o resultado atual (o último concurso do histórico),
// sem Svelte. Cada jogo é conferido pela mesma `acertosPorConcurso` da tela Conferir jogo (6.2).
// Descreve o que já foi sorteado: não diz nada sobre o próximo sorteio.
import type { ConcursoHistorico, Slug } from '../dados/tipos';
import { PARAMETROS_LOTERIA } from '../dados/tipos';
import { FAIXA_PREMIO } from '../jogos/conferencia-automatica';
import { acertosPorConcurso } from './conferir';

export interface JogoParaPremio {
  readonly id: string;
  readonly dezenas: readonly number[];
}

export interface FaixaPremiada {
  readonly acertos: number;
  /** Quantos jogos fizeram exatamente esse número de acertos. */
  readonly total: number;
  /** Ids dos jogos, na ordem recebida, até o limite pedido. */
  readonly jogoIds: readonly string[];
}

export interface PremiosDoConcurso {
  readonly concurso: number;
  /** Menor número de acertos que premia nesta loteria. */
  readonly faixaMinima: number;
  readonly totalJogos: number;
  /** Jogos premiados (soma das faixas). */
  readonly totalPremiados: number;
  /** Do maior número de acertos para o menor; inclui faixas sem nenhum jogo. */
  readonly faixas: readonly FaixaPremiada[];
}

/**
 * Confere os jogos contra UM concurso e agrupa os premiados por faixa, de `dezenasSorteadas`
 * até `FAIXA_PREMIO[slug]`. `limite` corta a lista de jogos de cada faixa (o total não é cortado).
 */
export function resumirPremiosDoConcurso(
  slug: Slug,
  jogos: readonly JogoParaPremio[],
  concurso: ConcursoHistorico,
  limite: number,
): PremiosDoConcurso {
  const faixaMinima = FAIXA_PREMIO[slug];
  const maior = PARAMETROS_LOTERIA[slug].dezenasSorteadas;
  const faixas = new Map<number, { total: number; jogoIds: string[] }>();
  for (let k = maior; k >= faixaMinima; k--) faixas.set(k, { total: 0, jogoIds: [] });
  let totalPremiados = 0;
  for (const jogo of jogos) {
    const acertos = acertosPorConcurso(slug, jogo.dezenas, [concurso])[0]?.acertos ?? 0;
    const faixa = faixas.get(acertos);
    if (!faixa) continue;
    faixa.total++;
    totalPremiados++;
    if (faixa.jogoIds.length < limite) faixa.jogoIds.push(jogo.id);
  }
  return {
    concurso: concurso[0],
    faixaMinima,
    totalJogos: jogos.length,
    totalPremiados,
    faixas: [...faixas].map(([acertos, f]) => ({ acertos, total: f.total, jogoIds: f.jogoIds })),
  };
}
