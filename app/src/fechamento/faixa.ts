// Regra de exclusão por faixa de grupo (9.7): moldura e miolo do volante da Lotofácil e a
// avaliação de viabilidade de uma faixa dentro de um universo. Funções puras.
//
// O volante é 5x5 (01-05, 06-10, ...). A moldura é a borda (16 dezenas) e o miolo o centro 3x3
// (9 dezenas). Todo jogo tem 15 dezenas, cada uma ou da moldura ou do miolo: m dezenas da moldura
// significam 15-m do miolo, então uma faixa da moldura equivale à faixa espelhada do miolo.
import { textos } from '../lib/textos';
import { DEZENAS_POR_JOGO, type FaixaGrupo } from './tipos';

export const MOLDURA: readonly number[] = [
  1, 2, 3, 4, 5, 6, 10, 11, 15, 16, 20, 21, 22, 23, 24, 25,
];
export const MIOLO: readonly number[] = [7, 8, 9, 12, 13, 14, 17, 18, 19];

/** Padrão da preset "Moldura e miolo": 9 a 10 da moldura (5 a 6 do miolo). */
export const FAIXA_MOLDURA_PADRAO = { minimo: 9, maximo: 10 } as const;

/** Faixa do miolo que corresponde a uma faixa da moldura (e vice-versa): 15 - m, invertida. */
export function faixaEspelhada(faixa: { minimo: number; maximo: number }): {
  minimo: number;
  maximo: number;
} {
  return {
    minimo: DEZENAS_POR_JOGO - faixa.maximo,
    maximo: DEZENAS_POR_JOGO - faixa.minimo,
  };
}

export type ViabilidadeFaixa =
  | {
      readonly viavel: true;
      /** Dezenas do grupo que estão no universo. */
      readonly noUniverso: number;
      /** Menor e maior número de dezenas do grupo que um jogo do universo pode ter (sem a faixa). */
      readonly possivelMinimo: number;
      readonly possivelMaximo: number;
      /** O mesmo, depois de aplicar a faixa: de quantas dezenas do grupo os jogos terão, de fato. */
      readonly efetivoMinimo: number;
      readonly efetivoMaximo: number;
    }
  | { readonly viavel: false; readonly detalhe: string };

/**
 * Confere se algum jogo de 15 dezenas do universo respeita a faixa (a regra sozinha, sem as
 * outras restrições). Um jogo tem k dezenas do grupo e 15-k de fora: k <= u (dezenas do grupo no
 * universo), 15-k <= N-u. Supõe universo e faixa já válidos (inteiros, minimo >= 0).
 */
export function avaliarFaixa(universo: readonly number[], faixa: FaixaGrupo): ViabilidadeFaixa {
  const d = textos.fechamento.detalhes;
  if (faixa.minimo > faixa.maximo) {
    return { viavel: false, detalhe: d.faixaMinMaior(faixa.minimo, faixa.maximo) };
  }
  const grupo = new Set(faixa.dezenas);
  const u = universo.filter((x) => grupo.has(x)).length;
  const fora = universo.length - u;
  const possivelMinimo = Math.max(0, DEZENAS_POR_JOGO - fora);
  const possivelMaximo = Math.min(u, DEZENAS_POR_JOGO);
  if (u === 0 && faixa.minimo > 0) {
    return { viavel: false, detalhe: d.faixaSemDezenas(faixa.minimo) };
  }
  const menor = Math.max(faixa.minimo, possivelMinimo);
  const maior = Math.min(faixa.maximo, possivelMaximo);
  if (menor > maior) {
    return {
      viavel: false,
      detalhe: d.faixaImpossivel(
        faixa.minimo,
        faixa.maximo,
        u,
        fora,
        possivelMinimo,
        possivelMaximo,
      ),
    };
  }
  return {
    viavel: true,
    noUniverso: u,
    possivelMinimo,
    possivelMaximo,
    efetivoMinimo: menor,
    efetivoMaximo: maior,
  };
}
