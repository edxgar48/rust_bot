// Apoio dos testes de tela do Fechamento (9.4 e 9.5): montagem, fonte de dados com as fixtures
// reais, leitura do DOM e geradores de jogos distintos. Sem rede.
import { flushSync, mount, unmount, type Component } from 'svelte';
import { expect, vi } from 'vitest';
import { ArmazenamentoEmMemoria } from '../src/dados/armazenamento';
import { criarCliente, type OpcoesSincronizacao } from '../src/dados/cliente';
import { garantirArquivos, type ResultadoGarantia } from '../src/dados/sob-demanda';
import type { ResultadoFechamento } from '../src/fechamento';
import * as nucleo from '../src/fechamento';
import { criarJogo, type JogoSalvo } from '../src/jogos/jogo';
import { RepositorioEmMemoria, type RepositorioJogos } from '../src/jogos/repositorio';
import { textos } from '../src/lib/textos';
import Fechamento from '../src/telas/Fechamento.svelte';
import { ServidorFalso, URL_BASE_TESTE, lerFixtureTexto } from './servidor-falso';

export const T1 = new Date('2026-10-14T12:30:00Z');
export const t = textos.fechamento.tela;

export interface Fonte {
  lerCache: ReturnType<typeof criarCliente>['lerCache'];
  garantir: (opcoes: OpcoesSincronizacao) => Promise<ResultadoGarantia>;
}

export function criarFonte(servidor: ServidorFalso, arm = new ArmazenamentoEmMemoria()): Fonte {
  const cliente = criarCliente({
    urlBase: URL_BASE_TESTE,
    fetch: (url, init) => servidor.fetch(url, init),
    armazenamento: arm,
    agora: () => T1,
  });
  return {
    lerCache: (o) => cliente.lerCache(o),
    garantir: (o) => garantirArquivos(cliente, o),
  };
}

// ---------------------------------------------------------------- montagem

let montado: Record<string, unknown> | null = null;

export function montar(
  servidor: ServidorFalso,
  extras: { fonte?: Fonte; jogos?: RepositorioJogos; hash?: string } = {},
): HTMLElement {
  location.hash = extras.hash ?? '#/conferir?loteria=lotofacil&secao=fechamento';
  const alvo = document.createElement('div');
  document.body.appendChild(alvo);
  montado = mount(Fechamento as unknown as Component<Record<string, unknown>>, {
    target: alvo,
    props: {
      fonte: extras.fonte ?? criarFonte(servidor),
      jogos: extras.jogos ?? new RepositorioEmMemoria(),
    },
  });
  flushSync();
  return alvo;
}

export function desmontar(): void {
  if (montado) void unmount(montado);
  montado = null;
  document.body.innerHTML = '';
}

// ---------------------------------------------------------------- DOM

export const texto = (e: Element | null | undefined): string =>
  (e?.textContent ?? '').replace(/\s+/g, ' ').trim();

export const botao = (alvo: ParentNode, rotulo: string) =>
  Array.from(alvo.querySelectorAll('button')).find((b) => texto(b) === rotulo) as
    HTMLButtonElement | undefined;

export const radio = (alvo: ParentNode, rotulo: string) =>
  Array.from(alvo.querySelectorAll<HTMLButtonElement>('[role="radio"]')).find((b) =>
    texto(b).includes(rotulo),
  )!;

export const universoEl = (alvo: HTMLElement) => alvo.querySelector('.volante')!;
export const secaoEl = (alvo: HTMLElement, id: string) =>
  alvo.querySelector(`#${id}`)!.parentElement!;
/** A bola da dezena; nos seletores de grupo, a que está fora do universo traz ", fora do universo". */
export const bola = (raiz: ParentNode, d: number) =>
  raiz.querySelector<HTMLButtonElement>(
    `button[aria-label="Dezena ${d}"][aria-pressed], button[aria-label="${t.grupos.dezenaForaRotulo(d)}"][aria-pressed]`,
  )!;

export function marcar(raiz: ParentNode, dezenas: readonly number[]): void {
  for (const d of dezenas) bola(raiz, d).click();
  flushSync();
}

export const alertas = (alvo: ParentNode): string[] =>
  Array.from(alvo.querySelectorAll('[role="alert"]')).map(texto);

export const universoMarcado = (alvo: HTMLElement): number[] =>
  Array.from(universoEl(alvo).querySelectorAll('button[aria-pressed="true"]')).map((b) =>
    Number(b.getAttribute('aria-label')!.replace('Dezena ', '')),
  );

export const botaoSugerir = (alvo: ParentNode) =>
  Array.from(alvo.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
    texto(b).startsWith('Sugerir '),
  )!;

export const seletorSugestao = (alvo: ParentNode) =>
  alvo.querySelector<HTMLSelectElement>('.controles select')!;

export function escolherQuantidade(alvo: ParentNode, n: number): void {
  const seletor = seletorSugestao(alvo);
  seletor.value = String(n);
  seletor.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

export async function calcular(alvo: HTMLElement): Promise<void> {
  botao(alvo, t.calcular)!.click();
  flushSync();
}

// ---------------------------------------------------------------- dados

export const faixa = (de: number, ate: number): number[] =>
  Array.from({ length: ate - de + 1 }, (_, i) => de + i);

interface CruTabela {
  concurso: number;
  dezenas: { dezena: number; posicao: number }[];
}
export const tabelaCrua = JSON.parse(lerFixtureTexto('lotofacil/tabela_geral.json')) as CruTabela;
export const historicoCru = JSON.parse(lerFixtureTexto('lotofacil/historico.json')) as {
  concursos: [number, string, number[]][];
};

/** As n dezenas de menor posição, direto do JSON da fixture. */
export const topo = (n: number): number[] =>
  [...tabelaCrua.dezenas]
    .sort((a, b) => a.posicao - b.posicao)
    .slice(0, n)
    .map((d) => d.dezena)
    .sort((a, b) => a - b);

/** As primeiras `quantidade` combinações de `k` dezenas de 1..n (distintas entre si). */
export function combinacoes(n: number, k: number, quantidade: number): number[][] {
  const saida: number[][] = [];
  const idx = Array.from({ length: k }, (_, i) => i);
  while (saida.length < quantidade) {
    saida.push(idx.map((i) => i + 1));
    let i = k - 1;
    while (i >= 0 && idx[i] === n - k + i) i--;
    if (i < 0) break;
    idx[i] = (idx[i] as number) + 1;
    for (let j = i + 1; j < k; j++) idx[j] = (idx[j - 1] as number) + 1;
  }
  return saida;
}

export function resultadoCom(jogos: readonly (readonly number[])[]): ResultadoFechamento {
  return {
    universo: faixa(1, 21),
    coberturaPedida: 14,
    coberturaAlvo: 14,
    jogos,
    verificacao: {
      sorteiosVerificados: 54264,
      piorAcerto: 14,
      cobertura: 14,
      distribuicao: new Array<number>(16).fill(0),
    },
    avisos: [],
  };
}

/** Quina distintas já salvas (o teto de Meus jogos é por loteria: não contam para a Lotofácil). */
export async function repoComQuina(quantidade: number): Promise<RepositorioEmMemoria> {
  const repo = new RepositorioEmMemoria();
  const jogos: JogoSalvo[] = combinacoes(80, 5, quantidade).map((dezenas, i) => {
    const c = criarJogo({ loteria: 'quina', dezenas, nome: `Quina ${i}` }, `q${i}`, T1);
    if (!c.ok) throw new Error('jogo de teste inválido');
    return c.valor;
  });
  await repo.gravar(jogos);
  return repo;
}

/**
 * Jogos da Lotofácil distintos já salvos. Todos levam a dezena 25, que nenhum fechamento do
 * universo 1..21 usa: nunca coincidem com o lote que o teste vai salvar.
 */
export async function repoComLotofacil(quantidade: number): Promise<RepositorioEmMemoria> {
  const repo = new RepositorioEmMemoria();
  const jogos: JogoSalvo[] = combinacoes(24, 14, quantidade).map((dezenas, i) => {
    const c = criarJogo(
      { loteria: 'lotofacil', dezenas: [...dezenas, 25], nome: `Lotofácil ${i}` },
      `l${i}`,
      T1,
    );
    if (!c.ok) throw new Error('jogo de teste inválido');
    return c.valor;
  });
  await repo.gravar(jogos);
  return repo;
}

/** O mesmo `executarFechamento` controlável do teste (o arquivo de teste faz o vi.mock). */
export const executar = vi.mocked(nucleo.executarFechamento);

/** Faz o cálculo devolver `resultado` e espera a tela mostrá-lo. */
export async function mostrarResultado(
  alvo: HTMLElement,
  resultado: ResultadoFechamento,
): Promise<void> {
  executar.mockResolvedValueOnce({ estado: 'concluido', resultado });
  marcar(universoEl(alvo), faixa(1, 16));
  await calcular(alvo);
  await vi.waitFor(() => expect(alvo.querySelector('.total')).not.toBeNull());
}
