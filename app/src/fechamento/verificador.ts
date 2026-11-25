// Verificador da cobertura. Independente do gerador de propósito: não importa nada de
// `gerador.ts` nem de `combinacoes.ts`; enumera os C(N,15) sorteios possíveis por outro
// método (truque de Gosper sobre máscaras) e conta pontos por conta própria.
import { textos } from '../lib/textos';
import {
  COBERTURA_MAXIMA,
  COBERTURA_MINIMA,
  DEZENAS_POR_JOGO,
  DEZENA_MAXIMA,
  ErroFechamento,
  UNIVERSO_MAXIMO,
  UNIVERSO_MINIMO,
  type FaixaGrupo,
  type VerificacaoCobertura,
} from './tipos';

// Bits ligados por consulta a tabela de 11 bits (máscaras têm no máximo 21 bits).
const TABELA_BITS = new Uint8Array(1 << 11);
for (let i = 1; i < TABELA_BITS.length; i++) {
  TABELA_BITS[i] = (TABELA_BITS[i >> 1] as number) + (i & 1);
}

function bitsLigados(x: number): number {
  return (TABELA_BITS[x & 0x7ff] as number) + (TABELA_BITS[(x >>> 11) & 0x7ff] as number);
}

function binomialSimples(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

function universoValido(universo: readonly number[]): readonly number[] {
  const ordenado = [...universo].sort((a, b) => a - b);
  const ok =
    ordenado.length >= UNIVERSO_MINIMO &&
    ordenado.length <= UNIVERSO_MAXIMO &&
    ordenado.every(
      (d, i) => Number.isInteger(d) && d >= 1 && d <= DEZENA_MAXIMA && d !== ordenado[i - 1],
    );
  if (!ok) {
    throw new ErroFechamento(
      'universo',
      textos.fechamento.erros.universo(UNIVERSO_MINIMO, UNIVERSO_MAXIMO),
    );
  }
  return ordenado;
}

/**
 * Confere, por enumeração de todos os sorteios possíveis dentro do universo (15 dezenas
 * entre as N), o pior caso do conjunto de jogos. Não supõe nada sobre como os jogos
 * foram gerados e nunca usa a cobertura pedida: só informa o que de fato vale.
 */
export function verificarCobertura(
  universo: readonly number[],
  jogos: readonly (readonly number[])[],
  /** Opcional: chamada a cada lote de sorteios com o avanço (0 a 1); pode lançar para interromper. */
  acompanhar?: (fracao: number) => void,
): VerificacaoCobertura {
  const ordem = universoValido(universo);
  const n = ordem.length;
  const posicao = new Map<number, number>(ordem.map((d, i) => [d, i]));

  const mascaras: number[] = jogos.map((jogo) => {
    let m = 0;
    for (const d of jogo) {
      const p = posicao.get(d);
      if (p === undefined) {
        throw new ErroFechamento(
          'jogo',
          textos.fechamento.erros.jogo(textos.fechamento.detalhes.foraDoUniverso(d)),
        );
      }
      m |= 1 << p;
    }
    if (bitsLigados(m) !== DEZENAS_POR_JOGO || jogo.length !== DEZENAS_POR_JOGO) {
      throw new ErroFechamento(
        'jogo',
        textos.fechamento.erros.jogo(textos.fechamento.detalhes.jogoTamanho),
      );
    }
    return m;
  });

  const distribuicao = new Array<number>(DEZENAS_POR_JOGO + 1).fill(0);
  let sorteios = 0;
  const limite = 1 << n;
  const total = binomialSimples(n, DEZENAS_POR_JOGO);
  // Gosper: percorre, em ordem crescente, todas as máscaras de n bits com 15 bits ligados.
  let s = (1 << DEZENAS_POR_JOGO) - 1;
  while (s < limite) {
    let melhor = 0;
    for (let j = 0; j < mascaras.length && melhor < DEZENAS_POR_JOGO; j++) {
      const acertos = bitsLigados(s & (mascaras[j] as number));
      if (acertos > melhor) melhor = acertos;
    }
    distribuicao[melhor] = (distribuicao[melhor] as number) + 1;
    sorteios++;
    if (acompanhar !== undefined && (sorteios & 1023) === 0) {
      acompanhar(sorteios / total);
    }
    const baixo = s & -s;
    const sobe = s + baixo;
    s = sobe | (((s ^ sobe) >>> 2) / baixo);
  }

  let piorAcerto = DEZENAS_POR_JOGO;
  for (let p = 0; p <= DEZENAS_POR_JOGO; p++) {
    if ((distribuicao[p] as number) > 0) {
      piorAcerto = p;
      break;
    }
  }
  const cobertura = piorAcerto >= COBERTURA_MINIMA ? Math.min(piorAcerto, COBERTURA_MAXIMA) : null;
  return { sorteiosVerificados: sorteios, piorAcerto, cobertura, distribuicao };
}

/**
 * Quantos jogos violam alguma faixa (9.7): conta, por jogo, as dezenas do grupo e compara com o
 * mínimo e o máximo. Independente do gerador (sem máscaras): zero = todos respeitam a regra.
 */
export function jogosForaDasFaixas(
  universo: readonly number[],
  jogos: readonly (readonly number[])[],
  faixas: readonly FaixaGrupo[],
): number {
  if (faixas.length === 0) return 0;
  const noUniverso = new Set(universo);
  const grupos = faixas.map((f) => new Set(f.dezenas.filter((d) => noUniverso.has(d))));
  let fora = 0;
  for (const jogo of jogos) {
    const viola = faixas.some((f, i) => {
      const grupo = grupos[i] as Set<number>;
      let k = 0;
      for (const d of jogo) if (grupo.has(d)) k++;
      return k < f.minimo || k > f.maximo;
    });
    if (viola) fora++;
  }
  return fora;
}
