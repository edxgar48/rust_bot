// Geração do fechamento (9.1): guloso com ganho preguiçoso + remoção de jogos
// redundantes. Determinístico: não usa aleatoriedade nem relógio, e os empates se
// resolvem pela ordem lexicográfica dos jogos.
//
// Formulação: o universo tem N posições (0..N-1, bits de uma máscara). Um jogo J e um
// sorteio possível D são ambos conjuntos de 15 posições, e J acerta |J∩D| pontos.
// Cobertura G = todo D tem algum J com |J∩D| >= G. Se |J∩D| >= G, D se obtém de J
// trocando a <= 15-G posições por posições de fora de J; é essa "vizinhança" que o
// gerador percorre. Como a relação é simétrica, a vizinhança de D contém os jogos que
// cobrem D.
//
// Restrições: os jogos candidatos são só os que cumprem as restrições; os sorteios a
// cobrir são sempre todos os C(N,15). Se algum sorteio não tem candidato que o cubra
// com G pontos, G é reduzido até valer para todos (mínimo 11). Quem confirma a cobertura
// final é o verificador, e o conjunto nunca é apresentado como mínimo.
import { textos } from '../lib/textos';
import { binomial, contarBits, indicesDeCombinacoes, mascarasDeCombinacoes } from './combinacoes';
import {
  COBERTURA_MAXIMA,
  COBERTURA_MINIMA,
  DEZENAS_POR_JOGO,
  DEZENA_MAXIMA,
  ErroFechamento,
  UNIVERSO_MAXIMO,
  UNIVERSO_MINIMO,
  InterrupcaoFechamento,
  type AvisoFechamento,
  type EtapaFechamento,
  type OpcoesGeracao,
  type PedidoFechamento,
  type ResultadoFechamento,
} from './tipos';
import { avaliarFaixa } from './faixa';
import { jogosForaDasFaixas, verificarCobertura } from './verificador';

interface RestricoesMascaras {
  readonly fixas: number;
  readonly juntos: readonly number[];
  /** Grupos limitados (mínimo 0) e faixas (9.7): de `minimo` a `maximo` dezenas do grupo por jogo. */
  readonly limitados: readonly {
    readonly mascara: number;
    readonly minimo: number;
    readonly maximo: number;
  }[];
}

interface PedidoNormalizado {
  readonly universo: readonly number[];
  readonly cobertura: number;
  readonly restricoes: RestricoesMascaras;
  readonly temRestricoes: boolean;
}

function inteiroEm(x: unknown, minimo: number, maximo: number): x is number {
  return typeof x === 'number' && Number.isInteger(x) && x >= minimo && x <= maximo;
}

function erroRestricao(detalhe: string): ErroFechamento {
  return new ErroFechamento('restricao', textos.fechamento.erros.restricao(detalhe));
}

function normalizar(pedido: PedidoFechamento): PedidoNormalizado {
  const { universo, cobertura } = pedido;
  const ordenado = Array.isArray(universo) ? [...universo].sort((a, b) => a - b) : [];
  const universoOk =
    ordenado.length >= UNIVERSO_MINIMO &&
    ordenado.length <= UNIVERSO_MAXIMO &&
    ordenado.every((d, i) => inteiroEm(d, 1, DEZENA_MAXIMA) && d !== ordenado[i - 1]);
  if (!universoOk) {
    throw new ErroFechamento(
      'universo',
      textos.fechamento.erros.universo(UNIVERSO_MINIMO, UNIVERSO_MAXIMO),
    );
  }
  if (!inteiroEm(cobertura, COBERTURA_MINIMA, COBERTURA_MAXIMA)) {
    throw new ErroFechamento(
      'cobertura',
      textos.fechamento.erros.cobertura(COBERTURA_MINIMA, COBERTURA_MAXIMA),
    );
  }

  const posicao = new Map<number, number>(ordenado.map((d, i) => [d, i]));
  const bit = (d: unknown): number => {
    const p = typeof d === 'number' ? posicao.get(d) : undefined;
    if (p === undefined) {
      throw erroRestricao(textos.fechamento.detalhes.foraDoUniverso(Number(d)));
    }
    return 1 << p;
  };
  const mascaraDe = (dezenas: readonly number[]): number => dezenas.reduce((m, d) => m | bit(d), 0);

  const r = pedido.restricoes ?? {};
  const fixas = mascaraDe(r.fixas ?? []);
  const qtdFixas = contarBits(fixas);
  if (qtdFixas !== (r.fixas ?? []).length) {
    throw erroRestricao(textos.fechamento.detalhes.fixasRepetidas);
  }
  if (qtdFixas > DEZENAS_POR_JOGO) {
    throw new ErroFechamento(
      'contraditorias',
      textos.fechamento.erros.contraditorias(textos.fechamento.detalhes.fixasDemais(qtdFixas)),
    );
  }

  // Decisão do usuário 2026-11-25: grupos (junto, limitado) podem trazer dezenas que não estão no
  // universo; elas simplesmente não contam. Só dezenas inválidas (não inteiras, fora de 1..25) são erro.
  const validarGrupo = (grupo: readonly number[]): number[] => {
    if (!Array.isArray(grupo)) throw erroRestricao(textos.fechamento.detalhes.grupoPequeno);
    for (const d of grupo) {
      if (!inteiroEm(d, 1, DEZENA_MAXIMA))
        throw erroRestricao(textos.fechamento.detalhes.foraDoUniverso(Number(d)));
    }
    return [...grupo];
  };
  const dentroDoUniverso = (grupo: readonly number[]): number[] =>
    grupo.filter((d) => posicao.has(d));

  const juntos: number[] = [];
  for (const bruto of r.juntos ?? []) {
    const grupo = validarGrupo(bruto);
    if (new Set(grupo).size !== grupo.length || grupo.length < 2) {
      throw erroRestricao(textos.fechamento.detalhes.grupoPequeno);
    }
    // Dezenas de fora do universo nunca entram em jogo algum: o grupo vale só com as de dentro, e
    // com menos de 2 delas não restringe nada.
    const dentro = dentroDoUniverso(grupo);
    if (dentro.length >= 2) juntos.push(mascaraDe(dentro));
  }

  const limitados: { mascara: number; minimo: number; maximo: number }[] = [];
  for (const g of r.limitados ?? []) {
    const grupo = validarGrupo(g.dezenas);
    if (new Set(grupo).size !== grupo.length || grupo.length < 1) {
      throw erroRestricao(textos.fechamento.detalhes.grupoVazio);
    }
    if (!inteiroEm(g.maximo, 0, DEZENA_MAXIMA)) {
      throw erroRestricao(textos.fechamento.detalhes.limiteInvalido);
    }
    // Só as dezenas do universo contam; sem nenhuma, o grupo não restringe nada.
    const m = mascaraDe(dentroDoUniverso(grupo));
    if (m === 0) continue;
    const fixasNoGrupo = contarBits(m & fixas);
    if (fixasNoGrupo > g.maximo) {
      throw new ErroFechamento(
        'contraditorias',
        textos.fechamento.erros.contraditorias(
          textos.fechamento.detalhes.fixasNoLimitado(fixasNoGrupo, g.maximo),
        ),
      );
    }
    limitados.push({ mascara: m, minimo: 0, maximo: g.maximo });
  }

  // Faixas (9.7): só contam as dezenas do grupo que estão no universo; faixa impossível é erro.
  for (const f of r.faixas ?? []) {
    const grupoOk =
      Array.isArray(f.dezenas) &&
      f.dezenas.length >= 1 &&
      f.dezenas.every((d, i) => inteiroEm(d, 1, DEZENA_MAXIMA) && f.dezenas.indexOf(d) === i);
    if (!grupoOk) throw erroRestricao(textos.fechamento.detalhes.faixaGrupoInvalido);
    if (!inteiroEm(f.minimo, 0, DEZENA_MAXIMA) || !inteiroEm(f.maximo, 0, DEZENA_MAXIMA)) {
      throw erroRestricao(textos.fechamento.detalhes.faixaLimiteInvalido);
    }
    const viabilidade = avaliarFaixa(ordenado, f);
    if (!viabilidade.viavel) {
      throw new ErroFechamento(
        'contraditorias',
        textos.fechamento.erros.contraditorias(viabilidade.detalhe),
      );
    }
    const dentro = f.dezenas.filter((d) => posicao.has(d));
    const m = mascaraDe(dentro);
    const fixasNoGrupo = contarBits(m & fixas);
    if (fixasNoGrupo > f.maximo) {
      throw new ErroFechamento(
        'contraditorias',
        textos.fechamento.erros.contraditorias(
          textos.fechamento.detalhes.fixasNoLimitado(fixasNoGrupo, f.maximo),
        ),
      );
    }
    // Faixa que não restringe nada (cobre tudo que o universo permite) não vira regra.
    if (f.minimo <= viabilidade.possivelMinimo && f.maximo >= viabilidade.possivelMaximo) continue;
    limitados.push({ mascara: m, minimo: f.minimo, maximo: f.maximo });
  }

  return {
    universo: ordenado,
    cobertura,
    restricoes: { fixas, juntos, limitados },
    temRestricoes: fixas !== 0 || juntos.length > 0 || limitados.length > 0,
  };
}

function cumpre(jogo: number, r: RestricoesMascaras): boolean {
  if ((jogo & r.fixas) !== r.fixas) return false;
  for (const g of r.juntos) {
    const dentro = jogo & g;
    if (dentro !== 0 && dentro !== g) return false;
  }
  for (const l of r.limitados) {
    const k = contarBits(jogo & l.mascara);
    if (k > l.maximo || k < l.minimo) return false;
  }
  return true;
}

/** Percorre os conjuntos que diferem de um jogo em até `raio` trocas. */
class Vizinhanca {
  private readonly n: number;
  private readonly k: number;
  private readonly raio: number;
  private readonly combosJogo: Uint8Array[] = [];
  private readonly combosFora: Uint8Array[] = [];
  private readonly retiradas: Int32Array;
  private readonly entradas: Int32Array;
  private readonly dentro = new Int32Array(DEZENAS_POR_JOGO);
  private readonly fora = new Int32Array(UNIVERSO_MAXIMO);
  /** Quantidade de sorteios na vizinhança de um jogo (limite superior do ganho). */
  readonly tamanho: number;

  constructor(n: number, raio: number) {
    this.n = n;
    this.k = n - DEZENAS_POR_JOGO;
    this.raio = Math.min(raio, this.k);
    let tamanho = 0;
    let maiorJogo = 1;
    let maiorFora = 1;
    for (let a = 0; a <= this.raio; a++) {
      this.combosJogo.push(indicesDeCombinacoes(DEZENAS_POR_JOGO, a));
      this.combosFora.push(indicesDeCombinacoes(this.k, a));
      tamanho += binomial(DEZENAS_POR_JOGO, a) * binomial(this.k, a);
      maiorJogo = Math.max(maiorJogo, binomial(DEZENAS_POR_JOGO, a));
      maiorFora = Math.max(maiorFora, binomial(this.k, a));
    }
    this.tamanho = tamanho;
    this.retiradas = new Int32Array(maiorJogo);
    this.entradas = new Int32Array(maiorFora);
  }

  private posicoes(jogo: number): void {
    let i = 0;
    let j = 0;
    for (let p = 0; p < this.n; p++) {
      if ((jogo >>> p) & 1) this.dentro[i++] = p;
      else this.fora[j++] = p;
    }
  }

  private submascaras(
    posicoes: Int32Array,
    combos: Uint8Array,
    a: number,
    total: number,
    saida: Int32Array,
  ): void {
    for (let c = 0; c < total; c++) {
      let m = 0;
      for (let i = 0; i < a; i++) m |= 1 << (posicoes[combos[c * a + i] as number] as number);
      saida[c] = m;
    }
  }

  /**
   * Chama `visitar(sorteio)` para cada sorteio da vizinhança; para no primeiro que
   * devolver `true` e então devolve `true`.
   */
  percorrer(jogo: number, visitar: (sorteio: number) => boolean): boolean {
    this.posicoes(jogo);
    for (let a = 0; a <= this.raio; a++) {
      const nr = binomial(DEZENAS_POR_JOGO, a);
      const ne = binomial(this.k, a);
      this.submascaras(this.dentro, this.combosJogo[a] as Uint8Array, a, nr, this.retiradas);
      this.submascaras(this.fora, this.combosFora[a] as Uint8Array, a, ne, this.entradas);
      for (let r = 0; r < nr; r++) {
        const base = jogo & ~(this.retiradas[r] as number);
        for (let e = 0; e < ne; e++) {
          if (visitar(base | (this.entradas[e] as number))) return true;
        }
      }
    }
    return false;
  }
}

const PESO = 65536;

/** Trabalho aproximado (visitas) tolerado por rodada do guloso; define o tamanho da fila.
 * Mantido em 20 milhões (9.2, N=21 neste PC): 80 milhões tira 1 jogo em G=12/13 (116 e 21 contra 119 e
 * 22) e 200 milhões 3 a 6 jogos (113 e 20), ao custo de 3 a 15 vezes mais tempo (G=13: 2,3 s,
 * 6,3 s, 12,4 s; G=12: 1,4 s, 7,5 s, 21,8 s). Ganho de 2 a 5% não paga o risco de estourar o teto
 * de tempo em celular. Mudar este valor muda os jogos gerados. */
const ORCAMENTO_RODADA = 20_000_000;
/** Trabalho (visitas) entre dois pontos de controle: cancelar/progredir reage em poucos ms. */
const TRABALHO_ENTRE_PONTOS = 2_000_000;
const MINIMO_FILA = 500;
/** Candidatos avaliados por sorteio descoberto na etapa de completar. */
const CANDIDATOS_NA_COMPLETUDE = 64;

/** Chave de prioridade: maior ganho primeiro; empate, menor índice. */
const chaveDe = (ganho: number, id: number): number => ganho * PESO + (PESO - 1 - id);

/** Fila de prioridade (máximo) de candidatos. */
class Fila {
  private readonly chaves: Float64Array;
  private readonly ids: Int32Array;
  tamanho = 0;

  constructor(capacidade: number) {
    this.chaves = new Float64Array(capacidade);
    this.ids = new Int32Array(capacidade);
  }

  /** Mesmo ganho e ids em ordem crescente já formam um heap válido. */
  carregarOrdenado(ids: Int32Array, ganho: number): void {
    for (let i = 0; i < ids.length; i++) {
      this.ids[i] = ids[i] as number;
      this.chaves[i] = chaveDe(ganho, ids[i] as number);
    }
    this.tamanho = ids.length;
  }

  empurrar(id: number, ganho: number): void {
    let i = this.tamanho++;
    const chave = chaveDe(ganho, id);
    while (i > 0) {
      const pai = (i - 1) >> 1;
      if ((this.chaves[pai] as number) >= chave) break;
      this.chaves[i] = this.chaves[pai] as number;
      this.ids[i] = this.ids[pai] as number;
      i = pai;
    }
    this.chaves[i] = chave;
    this.ids[i] = id;
  }

  topoChave(): number {
    return this.chaves[0] as number;
  }

  retirar(): number {
    const topo = this.ids[0] as number;
    const ultimo = --this.tamanho;
    if (ultimo > 0) {
      const chave = this.chaves[ultimo] as number;
      const id = this.ids[ultimo] as number;
      let i = 0;
      for (;;) {
        let filho = 2 * i + 1;
        if (filho >= ultimo) break;
        if (
          filho + 1 < ultimo &&
          (this.chaves[filho + 1] as number) > (this.chaves[filho] as number)
        ) {
          filho++;
        }
        if ((this.chaves[filho] as number) <= chave) break;
        this.chaves[i] = this.chaves[filho] as number;
        this.ids[i] = this.ids[filho] as number;
        i = filho;
      }
      this.chaves[i] = chave;
      this.ids[i] = id;
    }
    return topo;
  }
}

/** Dezenas de uma máscara, em ordem crescente, traduzidas para o universo. */
function dezenasDe(mascara: number, universo: readonly number[]): number[] {
  const saida: number[] = [];
  for (let p = 0; p < universo.length; p++) {
    if ((mascara >>> p) & 1) saida.push(universo[p] as number);
  }
  return saida;
}

function compararJogos(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < a.length; i++) {
    const d = (a[i] as number) - (b[i] as number);
    if (d !== 0) return d;
  }
  return 0;
}

/**
 * Gera um conjunto de jogos de 15 dezenas para o universo, com a cobertura mínima pedida
 * (ou a maior possível com as restrições, nunca abaixo de 11) e confere o resultado.
 * Lança `ErroFechamento` para pedido inválido ou restrições contraditórias.
 */
export function gerarFechamento(
  pedido: PedidoFechamento,
  opcoes: OpcoesGeracao = {},
): ResultadoFechamento {
  const p = normalizar(pedido);
  const n = p.universo.length;

  // Pontos de controle cooperativos (entre rodadas): só consultam os callbacks e podem
  // lançar `InterrupcaoFechamento`; não leem relógio nem alteram o que é gerado.
  const tetoJogos = opcoes.tetoJogos ?? Infinity;
  let jogosAteAgora = 0;
  let trabalho = 0;
  const controle = (
    etapa: EtapaFechamento,
    fracao: number,
    custo: number,
    forcar = false,
  ): void => {
    trabalho += custo;
    if (!forcar && trabalho < TRABALHO_ENTRE_PONTOS) return;
    trabalho = 0;
    const motivo = opcoes.deveInterromper?.() ?? null;
    if (motivo !== null) throw new InterrupcaoFechamento(motivo);
    opcoes.aoProgredir?.({ etapa, fracao: Math.min(1, Math.max(0, fracao)), jogos: jogosAteAgora });
  };
  controle('preparando', 0, 0, true);

  // Os jogos candidatos e os sorteios possíveis são o mesmo conjunto de máscaras.
  const mascaras = mascarasDeCombinacoes(n, DEZENAS_POR_JOGO);
  const total = mascaras.length;
  const indice = new Int32Array(1 << n).fill(-1);
  for (let i = 0; i < total; i++) indice[mascaras[i] as number] = i;
  controle('preparando', 1, 0, true);

  const valido = new Uint8Array(total);
  let candidatos = 0;
  for (let i = 0; i < total; i++) {
    if (!p.temRestricoes || cumpre(mascaras[i] as number, p.restricoes)) {
      valido[i] = 1;
      candidatos++;
    }
  }
  if (candidatos === 0) {
    throw new ErroFechamento(
      'contraditorias',
      textos.fechamento.erros.contraditorias(textos.fechamento.detalhes.nenhumJogoValido),
    );
  }

  // Cobertura efetivamente buscada: a pedida, ou a maior até 11 que todo sorteio admite.
  const alvo = new Uint8Array(total).fill(1);
  let coberturaAlvo = p.cobertura;
  if (p.temRestricoes) {
    for (let g = p.cobertura; g >= COBERTURA_MINIMA; g--) {
      coberturaAlvo = g;
      const viz = new Vizinhanca(n, DEZENAS_POR_JOGO - g);
      const passoG = (p.cobertura - g) / (p.cobertura - COBERTURA_MINIMA + 1);
      const fatiaG = 1 / (p.cobertura - COBERTURA_MINIMA + 1);
      let semCandidato = 0;
      if (candidatos * 256 < total) {
        // Poucos candidatos: marca o que cada um cobre (custo: candidatos x vizinhança).
        alvo.fill(0);
        for (let i = 0; i < total; i++) {
          if (valido[i] === 0) continue;
          controle('restricoes', passoG + (i / total) * fatiaG, viz.tamanho);
          viz.percorrer(mascaras[i] as number, (s) => {
            alvo[indice[s] as number] = 1;
            return false;
          });
        }
        for (let d = 0; d < total; d++) if (alvo[d] === 0) semCandidato++;
      } else {
        // Muitos candidatos: a maioria dos sorteios acha um logo (parada antecipada).
        for (let d = 0; d < total; d++) {
          controle('restricoes', passoG + (d / total) * fatiaG, Math.min(viz.tamanho, 2000));
          const achou = viz.percorrer(
            mascaras[d] as number,
            (s) => valido[indice[s] as number] === 1,
          );
          alvo[d] = achou ? 1 : 0;
          if (!achou) semCandidato++;
        }
      }
      if (semCandidato === 0) break;
    }
  }

  const viz = new Vizinhanca(n, DEZENAS_POR_JOGO - coberturaAlvo);
  const coberto = new Uint8Array(total);
  let faltam = 0;
  for (let d = 0; d < total; d++) faltam += alvo[d] as number;
  const faltavam = faltam;

  const ganhoDe = (id: number): number => {
    let ganho = 0;
    viz.percorrer(mascaras[id] as number, (s) => {
      const d = indice[s] as number;
      if (alvo[d] === 1 && coberto[d] === 0) ganho++;
      return false;
    });
    return ganho;
  };
  const cobrir = (id: number): void => {
    viz.percorrer(mascaras[id] as number, (s) => {
      const d = indice[s] as number;
      if (alvo[d] === 1 && coberto[d] === 0) {
        coberto[d] = 1;
        faltam--;
      }
      return false;
    });
  };

  // Guloso preguiçoso: o ganho só diminui, então um ganho recalculado que continua no
  // topo da fila é o maior de verdade. Empate: menor índice (ordem lexicográfica).
  // Com vizinhança grande (cobertura baixa) cada rodada custaria candidatos x vizinhança;
  // então só entra na fila um subconjunto fixo (passo regular sobre os candidatos) que
  // respeita ORCAMENTO_RODADA. O que a fila não cobrir é completado abaixo.
  const tamanhoFila = Math.min(
    candidatos,
    Math.max(MINIMO_FILA, Math.floor(ORCAMENTO_RODADA / viz.tamanho)),
  );
  const passo = Math.ceil(candidatos / tamanhoFila);
  const ids = new Int32Array(Math.ceil(candidatos / passo));
  let nIds = 0;
  for (let i = 0, c = 0; i < total; i++) {
    if (valido[i] !== 1) continue;
    if (c++ % passo === 0) ids[nIds++] = i;
  }
  const fila = new Fila(nIds);
  fila.carregarOrdenado(ids.subarray(0, nIds), viz.tamanho);

  const escolhidos: number[] = [];
  while (faltam > 0 && fila.tamanho > 0) {
    controle('selecionando', 1 - faltam / faltavam, viz.tamanho);
    const id = fila.retirar();
    const ganho = ganhoDe(id);
    if (ganho === 0) continue;
    if (fila.tamanho > 0 && chaveDe(ganho, id) < fila.topoChave()) {
      fila.empurrar(id, ganho);
      continue;
    }
    escolhidos.push(id);
    jogosAteAgora = escolhidos.length;
    if (jogosAteAgora > tetoJogos) throw new InterrupcaoFechamento('jogos');
    cobrir(id);
  }

  // Completa: para o primeiro sorteio ainda descoberto, entre os primeiros jogos válidos
  // que o cobrem escolhe o de maior ganho (empate: menor índice).
  let proximo = 0;
  while (faltam > 0) {
    controle('selecionando', 1 - faltam / faltavam, CANDIDATOS_NA_COMPLETUDE * viz.tamanho);
    while (alvo[proximo] === 0 || coberto[proximo] === 1) proximo++;
    let melhor = -1;
    let melhorGanho = 0;
    let vistos = 0;
    viz.percorrer(mascaras[proximo] as number, (s) => {
      const c = indice[s] as number;
      if (valido[c] !== 1) return false;
      const g = ganhoDe(c);
      if (g > melhorGanho || (g === melhorGanho && c < melhor)) {
        melhor = c;
        melhorGanho = g;
      }
      return ++vistos >= CANDIDATOS_NA_COMPLETUDE;
    });
    escolhidos.push(melhor);
    jogosAteAgora = escolhidos.length;
    if (jogosAteAgora > tetoJogos) throw new InterrupcaoFechamento('jogos');
    cobrir(melhor);
  }

  // Melhoria local: remove jogo cujos sorteios cobertos já são cobertos por outros, do
  // último escolhido para o primeiro, até nada mais sair.
  const vezes = new Uint16Array(total);
  for (const id of escolhidos) {
    viz.percorrer(mascaras[id] as number, (s) => {
      const d = indice[s] as number;
      vezes[d] = (vezes[d] as number) + 1;
      return false;
    });
  }
  const mantidos = new Set<number>(escolhidos);
  let mudou = true;
  while (mudou) {
    mudou = false;
    for (let i = escolhidos.length - 1; i >= 0; i--) {
      const id = escolhidos[i] as number;
      if (!mantidos.has(id)) continue;
      controle('reduzindo', 1 - i / escolhidos.length, viz.tamanho);
      const unico = viz.percorrer(mascaras[id] as number, (s) => {
        const d = indice[s] as number;
        return alvo[d] === 1 && vezes[d] === 1;
      });
      if (unico) continue;
      mantidos.delete(id);
      mudou = true;
      viz.percorrer(mascaras[id] as number, (s) => {
        const d = indice[s] as number;
        vezes[d] = (vezes[d] as number) - 1;
        return false;
      });
    }
  }

  jogosAteAgora = mantidos.size;
  const jogos = [...mantidos]
    .map((id) => dezenasDe(mascaras[id] as number, p.universo))
    .sort(compararJogos);

  if (jogos.length > tetoJogos) throw new InterrupcaoFechamento('jogos');
  const foraDaFaixa = jogosForaDasFaixas(p.universo, jogos, pedido.restricoes?.faixas ?? []);
  if (foraDaFaixa > 0) {
    throw new ErroFechamento(
      'jogo',
      textos.fechamento.erros.jogo(textos.fechamento.detalhes.faixaJogoFora(foraDaFaixa)),
    );
  }
  const verificacao = verificarCobertura(p.universo, jogos, (fracao) =>
    controle('verificando', fracao, 0, true),
  );
  const avisos: AvisoFechamento[] = [];
  if (coberturaAlvo < p.cobertura) {
    avisos.push({
      codigo: 'cobertura_reduzida',
      mensagem: textos.fechamento.avisos.coberturaReduzida(p.cobertura, coberturaAlvo),
    });
  }
  if (verificacao.cobertura === null) {
    avisos.push({ codigo: 'sem_cobertura', mensagem: textos.fechamento.avisos.semCobertura });
  }

  return {
    universo: p.universo,
    coberturaPedida: p.cobertura,
    coberturaAlvo,
    jogos,
    verificacao,
    avisos,
  };
}
