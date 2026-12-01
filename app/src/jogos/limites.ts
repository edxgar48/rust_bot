// Tetos de jogos guardados no aparelho, POR LOTERIA (decisão do usuário, 2026-12-01).
// A Lotofácil guarda até 10.000 jogos (fechamentos geram milhares); as demais, 1.000 cada.
// Um módulo sem dependências (só tipos): serviço, arquivo de backup, telas e textos leem daqui.
import type { Slug } from '../dados/tipos';

/** Máximo de jogos salvos de cada loteria. Um jogo de uma loteria não ocupa o teto de outra. */
export const MAXIMO_JOGOS_POR_LOTERIA: Readonly<Record<Slug, number>> = {
  lotofacil: 10_000,
  megasena: 1_000,
  quina: 1_000,
  lotomania: 1_000,
};

/** Teto de uma loteria. */
export function maximoDaLoteria(loteria: Slug): number {
  return MAXIMO_JOGOS_POR_LOTERIA[loteria];
}

/** Soma dos tetos: o máximo de jogos que cabe em um arquivo de backup (todas as loterias). */
export const MAXIMO_JOGOS_TOTAL: number = Object.values(MAXIMO_JOGOS_POR_LOTERIA).reduce(
  (soma, n) => soma + n,
  0,
);

/** Teto das loterias que não são a Lotofácil (todas iguais hoje) para o texto "de cada outra". */
export const MAXIMO_JOGOS_OUTRAS_LOTERIAS: number = Math.max(
  ...Object.entries(MAXIMO_JOGOS_POR_LOTERIA)
    .filter(([slug]) => slug !== 'lotofacil')
    .map(([, n]) => n),
);
