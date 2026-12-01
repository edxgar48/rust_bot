// Conferência de um conjunto de jogos contra o histórico (9.5c), sem Svelte. Cada jogo passa
// pela MESMA `conferirJogo` da tela Conferir jogo (6.2); aqui só se junta o que ela devolve.
// A conferência descreve o passado: não diz nada sobre o próximo sorteio.
import type { ConcursoHistorico, Slug } from '../dados/tipos';
import { ORCAMENTO_FATIA_MS, cederVez } from '../lib/cooperativo';
import { conferirJogo } from './conferir';

export interface MelhorDoJogo {
  /** Maior número de acertos que o jogo teve em algum concurso do histórico. */
  readonly acertos: number;
  /** Concurso mais recente em que isso aconteceu. */
  readonly concurso: number;
  /** Em quantos concursos o jogo teve esse resultado. */
  readonly vezes: number;
}

export interface FaixaDoConjunto {
  readonly acertos: number;
  /** Jogos cujo melhor resultado histórico é exatamente este. */
  readonly jogos: number;
}

export interface ResumoDoConjunto {
  readonly totalJogos: number;
  readonly totalConcursos: number;
  /** Na ordem dos jogos; `null` = histórico sem concursos. */
  readonly porJogo: readonly (MelhorDoJogo | null)[];
  /** Maior resultado de qualquer jogo do conjunto; `null` sem concursos. */
  readonly melhor: { readonly acertos: number; readonly jogos: number } | null;
  /** Do maior número de acertos para o menor, só as faixas que existem. */
  readonly faixas: readonly FaixaDoConjunto[];
}

/** Melhor resultado histórico de um jogo, a partir da conferência da 6.2. */
export function melhorDoJogo(
  slug: Slug,
  jogo: readonly number[],
  concursos: readonly ConcursoHistorico[],
): MelhorDoJogo | null {
  const { melhor } = conferirJogo(slug, jogo, concursos);
  if (melhor === null) return null;
  return {
    acertos: melhor.acertos,
    concurso: melhor.concursos[0] as number,
    vezes: melhor.concursos.length,
  };
}

/** Junta os resultados por jogo no resumo do conjunto. */
export function resumirConjunto(
  porJogo: readonly (MelhorDoJogo | null)[],
  totalConcursos: number,
): ResumoDoConjunto {
  const contagem = new Map<number, number>();
  for (const m of porJogo) {
    if (m !== null) contagem.set(m.acertos, (contagem.get(m.acertos) ?? 0) + 1);
  }
  const faixas = [...contagem]
    .map(([acertos, jogos]) => ({ acertos, jogos }))
    .sort((a, b) => b.acertos - a.acertos);
  const primeira = faixas[0];
  return {
    totalJogos: porJogo.length,
    totalConcursos,
    porJogo,
    melhor: primeira ? { acertos: primeira.acertos, jogos: primeira.jogos } : null,
    faixas,
  };
}

export interface OpcoesConferenciaConjunto {
  /** No máximo quantos jogos conferir antes de ceder a vez à tela (padrão 500). */
  readonly fatia?: number;
  /** Tempo máximo de uma fatia, em ms (padrão 40): o que vier primeiro, este ou `fatia`, encerra a fatia. */
  readonly orcamentoMs?: number;
  /** Relógio em ms (só para teste). */
  readonly agora?: () => number;
  readonly aoProgredir?: (conferidos: number, total: number) => void;
  /** Consultada a cada fatia; `true` interrompe e a função devolve `null`. */
  readonly cancelado?: () => boolean;
}

/**
 * Confere todos os jogos, cedendo a vez à tela entre as fatias (milhares de jogos contra
 * milhares de concursos levariam alguns segundos de uma vez em celular modesto). Cada fatia dura
 * no máximo `orcamentoMs`, então nenhuma pausa da tela passa de algumas dezenas de ms. Resultado
 * idêntico ao de conferir um a um; `null` se cancelado (nunca devolve resumo parcial).
 */
export async function conferirConjunto(
  slug: Slug,
  jogos: readonly (readonly number[])[],
  concursos: readonly ConcursoHistorico[],
  opcoes: OpcoesConferenciaConjunto = {},
): Promise<ResumoDoConjunto | null> {
  const fatia = Math.max(1, opcoes.fatia ?? 500);
  const orcamento = opcoes.orcamentoMs ?? ORCAMENTO_FATIA_MS;
  const agora = opcoes.agora ?? (() => performance.now());
  const porJogo: (MelhorDoJogo | null)[] = [];
  while (porJogo.length < jogos.length) {
    if (opcoes.cancelado?.()) return null;
    // Uma fatia: até `fatia` jogos ou até o orçamento de tempo acabar (sempre pelo menos um jogo).
    const inicio = agora();
    const limite = Math.min(jogos.length, porJogo.length + fatia);
    do {
      porJogo.push(melhorDoJogo(slug, jogos[porJogo.length] as readonly number[], concursos));
    } while (porJogo.length < limite && agora() - inicio < orcamento);
    opcoes.aoProgredir?.(porJogo.length, jogos.length);
    await cederVez();
  }
  if (opcoes.cancelado?.()) return null;
  return resumirConjunto(porJogo, concursos.length);
}
