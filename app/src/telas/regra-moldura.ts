// Regra "Moldura e miolo" do fechamento (9.7), sem Svelte: o estado da regra, a faixa que ela
// pede ao gerador e o percentual histórico. O percentual descreve o passado (em quantos concursos
// já sorteados a moldura teve a faixa escolhida) e não diz nada sobre o próximo sorteio. A
// contagem reaproveita `conferirJogo` (6.2): conferir a moldura como se fosse um jogo dá, em
// `porAcertos[k]`, quantos concursos tiveram exatamente k dezenas dela.
import type { ConcursoHistorico } from '../dados/tipos';
import {
  DEZENAS_POR_JOGO,
  FAIXA_MOLDURA_PADRAO,
  MOLDURA,
  faixaEspelhada,
  type FaixaGrupo,
} from '../fechamento';
import { textos } from '../lib/textos';
import { conferirJogo } from './conferir';

/** Escolha da pessoa: a faixa vale para a moldura; a do miolo é a espelhada (15 - m). */
export interface RegraMoldura {
  readonly ativa: boolean;
  readonly minimo: number;
  readonly maximo: number;
}

export const REGRA_MOLDURA_PADRAO: RegraMoldura = {
  ativa: false,
  minimo: FAIXA_MOLDURA_PADRAO.minimo,
  maximo: FAIXA_MOLDURA_PADRAO.maximo,
};

const limiteOk = (x: unknown): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= DEZENAS_POR_JOGO;

/** Regra saneada: valor fora de 0 a 15 volta ao padrão (min > max é permitido: a tela avisa). */
export function sanearRegra(r: Partial<RegraMoldura> | null | undefined): RegraMoldura {
  return {
    ativa: r?.ativa === true,
    minimo: limiteOk(r?.minimo) ? r.minimo : REGRA_MOLDURA_PADRAO.minimo,
    maximo: limiteOk(r?.maximo) ? r.maximo : REGRA_MOLDURA_PADRAO.maximo,
  };
}

/** As faixas que a regra pede ao gerador: vazio se desligada. */
export function faixasDaRegra(regra: RegraMoldura): readonly FaixaGrupo[] {
  return regra.ativa ? [{ dezenas: MOLDURA, minimo: regra.minimo, maximo: regra.maximo }] : [];
}

/** "Moldura de 9 a 10 dezenas por jogo (miolo de 5 a 6)": a descrição do .txt e da tela. */
export function descricaoDaRegra(regra: RegraMoldura): string {
  const miolo = faixaEspelhada(regra);
  return textos.fechamento.tela.regra.descricao(
    regra.minimo,
    regra.maximo,
    miolo.minimo,
    miolo.maximo,
  );
}

export interface PercentualHistorico {
  readonly totalConcursos: number;
  /** Concursos cuja moldura teve entre `minimo` e `maximo` dezenas. */
  readonly dentro: number;
}

/**
 * Em quantos concursos do histórico a moldura teve de `minimo` a `maximo` dezenas. `null` se
 * o histórico não tem concursos (não há percentual a mostrar).
 */
export function percentualHistorico(
  concursos: readonly ConcursoHistorico[],
  minimo: number,
  maximo: number,
): PercentualHistorico | null {
  if (concursos.length === 0) return null;
  const { porAcertos } = conferirJogo('lotofacil', MOLDURA, concursos);
  let dentro = 0;
  for (let k = Math.max(0, minimo); k <= maximo && k < porAcertos.length; k++) {
    dentro += porAcertos[k] as number;
  }
  return { totalConcursos: concursos.length, dentro };
}
