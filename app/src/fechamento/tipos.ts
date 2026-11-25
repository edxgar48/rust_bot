// Tipos do fechamento de jogos (Fase 9). Núcleo puro: sem DOM, rede nem armazenamento.
//
// Vocabulário: o *universo* é o conjunto de N dezenas escolhido (16 a 21). Um *jogo* tem
// 15 dezenas do universo. Um *sorteio possível* é qualquer conjunto de 15 dezenas do
// universo (são C(N,15)). A *cobertura mínima* G (11 a 14) pede que, para todo sorteio
// possível, algum jogo acerte G pontos ou mais. A cobertura é combinatória: não muda a
// chance de acertar o sorteio, só organiza as dezenas escolhidas.

export const DEZENA_MAXIMA = 25;
export const DEZENAS_POR_JOGO = 15;
export const UNIVERSO_MINIMO = 16;
export const UNIVERSO_MAXIMO = 21;
export const COBERTURA_MINIMA = 11;
export const COBERTURA_MAXIMA = 14;

export interface GrupoLimitado {
  readonly dezenas: readonly number[];
  /** No máximo `maximo` dezenas deste grupo em cada jogo (0 = nenhuma). */
  readonly maximo: number;
}

/**
 * Regra de exclusão por faixa (9.7): em cada jogo, entre `minimo` e `maximo` dezenas do grupo
 * (generaliza o grupo limitado, que só tem máximo). Aplicada antes de gerar: jogos fora da faixa
 * nem são candidatos. Diferente do grupo limitado, as `dezenas` podem incluir dezenas que não estão
 * no universo: só as que estão contam (o grupo é "a moldura", esteja ela inteira no universo ou não).
 */
export interface FaixaGrupo {
  readonly dezenas: readonly number[];
  /** No mínimo `minimo` dezenas do grupo em cada jogo (0 = sem mínimo). */
  readonly minimo: number;
  /** No máximo `maximo` dezenas do grupo em cada jogo. */
  readonly maximo: number;
}

/**
 * Decisão do usuário 2026-11-25: os grupos juntos, limitados e por faixa podem trazer dezenas que
 * não estão no universo; elas não contam (nunca entram em jogo algum). Um grupo sem dezenas
 * suficientes dentro do universo (menos de 2 no junto, nenhuma no limitado) não restringe nada.
 * Só as fixas precisam estar no universo (uma fixa de fora seria contraditória: é erro).
 */
export interface Restricoes {
  /** Entram em todos os jogos. Precisam estar no universo. */
  readonly fixas?: readonly number[];
  /** Cada grupo entra inteiro ou fica de fora, em cada jogo (só contam as dezenas do universo). */
  readonly juntos?: readonly (readonly number[])[];
  /** Em cada jogo, no máximo `maximo` dezenas de cada grupo (só contam as dezenas do universo). */
  readonly limitados?: readonly GrupoLimitado[];
  /** Em cada jogo, de `minimo` a `maximo` dezenas de cada grupo (9.7). */
  readonly faixas?: readonly FaixaGrupo[];
}

export interface PedidoFechamento {
  readonly universo: readonly number[];
  /** Cobertura mínima desejada, de 11 a 14 pontos. */
  readonly cobertura: number;
  readonly restricoes?: Restricoes;
}

export interface VerificacaoCobertura {
  /** C(N,15): sorteios possíveis dentro do universo, todos conferidos. */
  readonly sorteiosVerificados: number;
  /** Menor, entre todos os sorteios possíveis, do melhor resultado entre os jogos. */
  readonly piorAcerto: number;
  /**
   * Cobertura real confirmada: `piorAcerto` quando é de 11 a 14, senão `null`
   * (nenhuma cobertura de 11 pontos ou mais se sustenta).
   */
  readonly cobertura: number | null;
  /** `distribuicao[p]` = quantos sorteios têm como melhor resultado exatamente p pontos (p de 0 a 15). */
  readonly distribuicao: readonly number[];
}

export type CodigoAviso = 'cobertura_reduzida' | 'sem_cobertura';

export interface AvisoFechamento {
  readonly codigo: CodigoAviso;
  readonly mensagem: string;
}

export interface ResultadoFechamento {
  /** Universo em ordem crescente. */
  readonly universo: readonly number[];
  readonly coberturaPedida: number;
  /** Cobertura usada para gerar (menor que a pedida quando as restrições impedem a pedida). */
  readonly coberturaAlvo: number;
  /** Jogos de 15 dezenas, cada um em ordem crescente, e a lista em ordem lexicográfica. */
  readonly jogos: readonly (readonly number[])[];
  /**
   * O que o verificador confirmou por enumeração, e só isso. O conjunto vem de uma
   * heurística (guloso e remoção de jogos redundantes): o número de jogos não é
   * apresentado como mínimo.
   */
  readonly verificacao: VerificacaoCobertura;
  readonly avisos: readonly AvisoFechamento[];
}

/** Etapas da geração, na ordem em que aparecem. */
export type EtapaFechamento =
  'preparando' | 'restricoes' | 'selecionando' | 'reduzindo' | 'verificando';

export interface ProgressoFechamento {
  readonly etapa: EtapaFechamento;
  /** Avanço aproximado dentro da etapa, de 0 a 1 (não é previsão de tempo). */
  readonly fracao: number;
  /** Jogos escolhidos até agora (ainda não é o resultado). */
  readonly jogos: number;
}

/** Por que uma geração foi interrompida sem terminar. */
export type MotivoInterrupcao = 'cancelado' | 'tempo' | 'jogos';

/** Opções de execução; nenhuma delas muda o conjunto gerado, só se ele chega a sair. */
export interface OpcoesGeracao {
  /** Chamada de tempos em tempos (ponto de controle), entre rodadas de trabalho. */
  readonly aoProgredir?: (progresso: ProgressoFechamento) => void;
  /** Consultada nos mesmos pontos: devolva o motivo para interromper, ou `null` para seguir. */
  readonly deveInterromper?: () => MotivoInterrupcao | null;
  /** Interrompe (motivo 'jogos') se o conjunto passar deste número de jogos. */
  readonly tetoJogos?: number;
}

/** Lançada quando a geração é interrompida; nunca acompanha resultado parcial. */
export class InterrupcaoFechamento extends Error {
  readonly motivo: MotivoInterrupcao;

  constructor(motivo: MotivoInterrupcao) {
    super(`Fechamento interrompido: ${motivo}`);
    this.name = 'InterrupcaoFechamento';
    this.motivo = motivo;
  }
}

export type CodigoErroFechamento =
  'universo' | 'cobertura' | 'restricao' | 'contraditorias' | 'jogo';

export class ErroFechamento extends Error {
  readonly codigo: CodigoErroFechamento;

  constructor(codigo: CodigoErroFechamento, mensagem: string) {
    super(mensagem);
    this.name = 'ErroFechamento';
    this.codigo = codigo;
  }
}
