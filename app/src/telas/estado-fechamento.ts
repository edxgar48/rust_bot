// Escolhas do formulário de Fechamento guardadas ao trocar de seção da aba Conferir (a tela é
// desmontada). Mesmo padrão do rascunho-jogo.ts: só em memória de módulo, some ao recarregar a
// página e nunca vai para o disco. O resultado do cálculo NÃO é guardado (descreveria uma escolha
// que a pessoa pode ter deixado para trás): ao voltar, ela recalcula.
import {
  COBERTURA_MAXIMA,
  COBERTURA_MINIMA,
  UNIVERSO_MAXIMO,
  type GrupoLimitado,
} from '../fechamento';
import { sanearRegra, type RegraMoldura } from './regra-moldura';
import { QUANTIDADE_SUGERIDA_PADRAO, quantidadeValida } from './sugestao-fechamento';

export interface EstadoFechamento {
  readonly universo: readonly number[];
  /** Cobertura mínima pedida, como o seletor a guarda ("14"). */
  readonly cobertura: string;
  readonly fixas: readonly number[];
  readonly juntos: readonly (readonly number[])[];
  readonly limitados: readonly GrupoLimitado[];
  /** Regra Moldura e miolo (9.7): ligada ou não e a faixa de dezenas da moldura por jogo. */
  readonly regra: RegraMoldura;
  /** Tamanho escolhido para a sugestão pela Força. */
  readonly quantidadeSugestao: number;
  /** A sugestão já foi usada: a lista de grupos de evidência fica visível. */
  readonly sugestaoUsada: boolean;
}

let guardado: EstadoFechamento | null = null;

const dezenaOk = (d: unknown): d is number =>
  Number.isInteger(d) && (d as number) >= 1 && (d as number) <= 25;

/**
 * Cópia profunda e saneada: cai o que não é dezena de 1 a 25, repetições e grupos pequenos demais.
 * Decisão do usuário 2026-11-25: dezenas de grupos e fixas que estão FORA do universo ficam
 * guardadas (a pessoa pode montar os grupos antes ou depois do universo).
 */
function sanear(e: EstadoFechamento): EstadoFechamento {
  const universo = [...new Set(e.universo.filter(dezenaOk))]
    .sort((a, b) => a - b)
    .slice(0, UNIVERSO_MAXIMO);
  const limpa = (lista: readonly number[]): number[] =>
    [...new Set(lista.filter(dezenaOk))].sort((a, b) => a - b);
  const coberturaNumero = Number(e.cobertura);
  const coberturaOk =
    Number.isInteger(coberturaNumero) &&
    coberturaNumero >= COBERTURA_MINIMA &&
    coberturaNumero <= COBERTURA_MAXIMA;
  return {
    universo,
    cobertura: coberturaOk ? String(coberturaNumero) : String(COBERTURA_MAXIMA),
    fixas: limpa(e.fixas),
    juntos: e.juntos.map(limpa).filter((g) => g.length >= 2),
    limitados: e.limitados
      .map((g) => ({ dezenas: limpa(g.dezenas), maximo: g.maximo }))
      .filter((g) => g.dezenas.length >= 1 && Number.isInteger(g.maximo) && g.maximo >= 0),
    regra: sanearRegra(e.regra),
    quantidadeSugestao: quantidadeValida(e.quantidadeSugestao)
      ? e.quantidadeSugestao
      : QUANTIDADE_SUGERIDA_PADRAO,
    sugestaoUsada: e.sugestaoUsada === true,
  };
}

export function guardarEstadoFechamento(estado: EstadoFechamento): void {
  guardado = sanear(estado);
}

/** O que foi guardado (cópia), ou `null` se não há nada. */
export function lerEstadoFechamento(): EstadoFechamento | null {
  return guardado === null ? null : sanear(guardado);
}

export function limparEstadoFechamento(): void {
  guardado = null;
}
