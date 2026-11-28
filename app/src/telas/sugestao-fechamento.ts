// Sugestão pela Força para o fechamento (9.4), sem Svelte. Usa só a tabela_geral.json: a posição
// e a evidência de cada dezena vêm prontas do motor (o app não recalcula nada) e os grupos
// vêm de `agruparPorEvidencia`, a mesma função da seção "Por evidência" (7.4). A sugestão
// descreve o passado das dezenas; não indica quais saem no próximo sorteio.
import { DEZENAS_POR_JOGO, UNIVERSO_MAXIMO, UNIVERSO_MINIMO } from '../fechamento';
import type { TabelaGeralV1 } from '../dados/tipos';
import { agruparPorEvidencia } from './evidencia';
import { linhasDaTabela } from './forca';

/** Tamanho do universo sugerido por padrão (meio da faixa aceita pelo fechamento). */
export const QUANTIDADE_SUGERIDA_PADRAO = 18;

export interface UniversoSugerido {
  /**
   * As fixas mais as melhores por posição que ainda não são fixas, até `quantidade`, em ordem
   * crescente de dezena (a do volante). Vazio quando `fixasExcedem` (nada a aplicar).
   */
  readonly universo: readonly number[];
  /** Próximo concurso a que a tabela se refere. */
  readonly concurso: number;
  /** Quantas dezenas vieram da posição na tabela (as demais são fixas mantidas). */
  readonly sugeridas: number;
  /** Quantas fixas foram mantidas no universo. */
  readonly mantidas: number;
  /** Há mais fixas que `quantidade`: o universo não deve ser sobrescrito. */
  readonly fixasExcedem: boolean;
}

/** Inteiro de 16 a 21 (a faixa do universo do fechamento). */
export function quantidadeValida(quantidade: number): boolean {
  return (
    Number.isInteger(quantidade) && quantidade >= UNIVERSO_MINIMO && quantidade <= UNIVERSO_MAXIMO
  );
}

/**
 * Universo de `quantidade` dezenas que MANTÉM as fixas (decisão do usuário 2026-11-27): as fixas
 * mais as primeiras por posição (1 = mais forte) que ainda não são fixas, até completar. Com
 * fixas == quantidade, o universo é só as fixas; com fixas > quantidade, `fixasExcedem` e nada é
 * sugerido. `null` se a quantidade está fora de 16 a 21 ou se a tabela tem menos dezenas que isso.
 */
export function sugerirUniverso(
  tabela: TabelaGeralV1,
  quantidade: number,
  fixas: readonly number[] = [],
): UniversoSugerido | null {
  if (!quantidadeValida(quantidade)) return null;
  const linhas = linhasDaTabela(tabela);
  if (linhas.length < quantidade) return null;
  const unicas = [...new Set(fixas)];
  const base = { concurso: tabela.concurso, mantidas: unicas.length };
  if (unicas.length > quantidade) {
    return { ...base, universo: [], sugeridas: 0, fixasExcedem: true };
  }
  const completar = linhas
    .map((l) => l.dezena)
    .filter((d) => !unicas.includes(d))
    .slice(0, quantidade - unicas.length);
  return {
    ...base,
    universo: [...unicas, ...completar].sort((a, b) => a - b),
    sugeridas: completar.length,
    fixasExcedem: false,
  };
}

export interface GrupoSugerido {
  /** Chave do grupo de evidência ("fraca|vies"). */
  readonly chave: string;
  /** "Fraca · viés": o rótulo que a Força e as Estatísticas já usam. */
  readonly rotulo: string;
  /** Dezenas do grupo que estão no universo, em ordem crescente (sempre 2 ou mais). */
  readonly dezenas: readonly number[];
  /**
   * Máximo por jogo proposto para o grupo limitado: a parcela que o grupo teria, em média, num jogo de 15
   * dezenas do universo (tamanho x 15 / universo), arredondada para cima e sempre menor que o grupo.
   * Sozinho, nunca contradiz o universo: um jogo deixa de fora só universo-15 dezenas, então ele
   * tem pelo menos tamanho-(universo-15) do grupo, e o limite proposto nunca fica abaixo disso.
   */
  readonly maximoSugerido: number;
}

/**
 * Grupos de evidência restritos ao universo. Só entram grupos com grau e direção calculados e com
 * pelo menos 2 dezenas no universo (grupo de 1 dezena não restringe nada); "sem evidência
 * calculada" não vira sugestão. A ordem é a de `agruparPorEvidencia`.
 */
export function sugerirGrupos(tabela: TabelaGeralV1, universo: readonly number[]): GrupoSugerido[] {
  const noUniverso = new Set(universo);
  const grupos: GrupoSugerido[] = [];
  for (const grupo of agruparPorEvidencia(linhasDaTabela(tabela))) {
    if (grupo.grau === null || grupo.direcao === null) continue;
    const dezenas = grupo.dezenas.map((l) => l.dezena).filter((d) => noUniverso.has(d));
    if (dezenas.length < 2) continue;
    dezenas.sort((a, b) => a - b);
    grupos.push({
      chave: grupo.chave,
      rotulo: grupo.rotulo,
      dezenas,
      maximoSugerido: Math.min(
        dezenas.length - 1,
        Math.ceil(
          (dezenas.length * DEZENAS_POR_JOGO) / Math.max(universo.length, DEZENAS_POR_JOGO),
        ),
      ),
    });
  }
  return grupos;
}
