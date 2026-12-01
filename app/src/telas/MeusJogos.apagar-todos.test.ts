// "Apagar todos os jogos desta loteria" em Meus jogos (pedido de 2026-12-01): confirmação com a
// contagem, Cancelar seguro, Exportar antes (arquivo com TODAS as loterias), falha de gravação sem
// lista falsa, botão desabilitado sem jogos e a Início sem novidades depois.
import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServidorFalso, URL_BASE_TESTE } from '../../testes/servidor-falso';
import { abrirComCache } from '../dados/abertura';
import { ArmazenamentoEmMemoria } from '../dados/armazenamento';
import { criarCliente, type OpcoesSincronizacao, type ResultadoCache } from '../dados/cliente';
import { OPCOES_DA_ABERTURA } from '../dados/sob-demanda';
import type { Slug } from '../dados/tipos';
import { criarJogo, type JogoSalvo } from '../jogos/jogo';
import { calcularNovidades } from '../jogos/novidades';
import { RepositorioEmMemoria } from '../jogos/repositorio';
import { textos } from '../lib/textos';
import MeusJogos from './MeusJogos.svelte';

const T1 = new Date('2026-10-14T12:30:00Z');
const texto = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();

function jogo(id: string, loteria: Slug, dezenas: number[], conferidoAte: number | null = null) {
  const r = criarJogo({ loteria, dezenas, conferidoAte }, id, new Date('2026-10-14T12:00:00Z'));
  if (!r.ok) throw new Error(`fixture inválida: ${r.motivo}`);
  return r.valor;
}

async function repoCom(...jogos: JogoSalvo[]): Promise<RepositorioEmMemoria> {
  const repo = new RepositorioEmMemoria();
  await repo.gravar(jogos);
  return repo;
}

type Fonte = { lerCache: (o: OpcoesSincronizacao) => Promise<ResultadoCache | null> };
const semCache: Fonte = { lerCache: async () => null };

let montado: Record<string, unknown> | null = null;
function montar(jogos: RepositorioEmMemoria): HTMLElement {
  const alvo = document.createElement('div');
  document.body.appendChild(alvo);
  montado = mount(MeusJogos as unknown as Component<Record<string, unknown>>, {
    target: alvo,
    props: { jogos, fonte: semCache, aoConferir: () => undefined },
  });
  flushSync();
  return alvo;
}

const botao = (alvo: ParentNode, rotulo: string) =>
  Array.from(alvo.querySelectorAll('button')).find(
    (b) =>
      b.textContent?.trim().startsWith(rotulo) || b.getAttribute('aria-label')?.startsWith(rotulo),
  ) as HTMLButtonElement;
const radio = (alvo: HTMLElement, rotulo: string) =>
  Array.from(alvo.querySelectorAll<HTMLButtonElement>('[role="radio"]')).find((b) =>
    b.textContent?.includes(rotulo),
  ) as HTMLButtonElement;
const cartoes = (alvo: HTMLElement) => Array.from(alvo.querySelectorAll('.lista > li'));
const status = (alvo: HTMLElement) => texto(alvo.querySelector('.viva [role="status"]'));
const dialogo = () => document.querySelector('[role="dialog"]');
const esperarLista = (alvo: HTMLElement, n: number) =>
  vi.waitFor(() => expect(cartoes(alvo)).toHaveLength(n));
const abrir = async (alvo: HTMLElement) => {
  botao(alvo, textos.jogos.apagarTodos).click();
  await vi.waitFor(() => expect(dialogo()).not.toBeNull());
  return dialogo()!;
};

beforeEach(() => {
  localStorage.clear();
  location.hash = '#/conferir?loteria=quina&secao=jogos';
});

afterEach(() => {
  if (montado) void unmount(montado);
  montado = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  location.hash = '';
});

const TRES_QUINAS = [
  jogo('q1', 'quina', [1, 2, 3, 4, 5], 7000),
  jogo('q2', 'quina', [6, 7, 8, 9, 10]),
  jogo('q3', 'quina', [11, 12, 13, 14, 15]),
];
const OUTRAS = [
  jogo('m1', 'megasena', [1, 2, 3, 4, 5, 6], 2900),
  jogo('l1', 'lotofacil', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], 3000),
];

describe('Meus jogos: apagar todos os jogos desta loteria', () => {
  it('a confirmação mostra quantos jogos e de qual loteria, avisa que não há desfazer e foca Cancelar', async () => {
    const alvo = montar(await repoCom(...TRES_QUINAS, ...OUTRAS));
    await esperarLista(alvo, 3);
    const botaoPagina = botao(alvo, textos.jogos.apagarTodos);
    expect(botaoPagina.getAttribute('aria-label')).toBe(textos.jogos.apagarTodosAcao('Quina', 3));
    const d = await abrir(alvo);
    const t = texto(d);
    expect(d.getAttribute('aria-modal')).toBe('true');
    expect(t).toContain('Apagar todos os jogos da Quina?');
    expect(t).toContain('3 jogos da Quina serão apagados deste aparelho');
    expect(t).toContain('Os jogos das outras loterias não mudam');
    expect(t).toContain('Não dá para desfazer');
    expect(t).toContain('não há outra cópia');
    expect(t).toContain('todas as loterias, não só desta');
    expect(t).not.toMatch(/garant/i);
    // Foco inicial no botão seguro, nunca no destrutivo.
    expect(document.activeElement).toBe(botao(d, textos.jogos.cancelar));
    expect(botao(d, textos.jogos.apagarTodosConfirma(3))).toBeTruthy();
    expect(botao(d, textos.jogos.exportarAntes)).toBeTruthy();
  });

  it('1 jogo: texto no singular', async () => {
    const alvo = montar(await repoCom(TRES_QUINAS[0]!));
    await esperarLista(alvo, 1);
    const t = texto(await abrir(alvo));
    expect(t).toContain('1 jogo da Quina será apagado');
    expect(botao(dialogo()!, 'Apagar 1 jogo')).toBeTruthy();
  });

  it('Cancelar e Esc não apagam nada e devolvem o foco ao botão', async () => {
    const repo = await repoCom(...TRES_QUINAS, ...OUTRAS);
    const alvo = montar(repo);
    await esperarLista(alvo, 3);
    const gatilho = botao(alvo, textos.jogos.apagarTodos);
    const d = await abrir(alvo);
    botao(d, textos.jogos.cancelar).click();
    await vi.waitFor(() => expect(dialogo()).toBeNull());
    expect(await repo.listar()).toHaveLength(5);
    expect(document.activeElement).toBe(gatilho);

    await abrir(alvo);
    dialogo()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await vi.waitFor(() => expect(dialogo()).toBeNull());
    expect(await repo.listar()).toHaveLength(5);
  });

  it('confirmar apaga só a loteria da tela, mostra o estado vazio e não oferece desfazer', async () => {
    const repo = await repoCom(...TRES_QUINAS, ...OUTRAS);
    const alvo = montar(repo);
    await esperarLista(alvo, 3);
    const d = await abrir(alvo);
    botao(d, textos.jogos.apagarTodosConfirma(3)).click();
    flushSync();
    // Enquanto grava: botões travados e aviso falado "Apagando…".
    expect(botao(d, textos.jogos.apagandoTodos).disabled).toBe(true);
    expect(botao(d, textos.jogos.cancelar).disabled).toBe(true);
    expect(texto(d.querySelector('[role="status"]'))).toBe(textos.jogos.apagandoTodos);
    await vi.waitFor(() => expect(status(alvo)).toBe(textos.jogos.todosApagados('Quina', 3)));
    expect(dialogo()).toBeNull();
    await esperarLista(alvo, 0);
    expect(texto(alvo)).toContain(textos.jogos.vazio('Quina'));
    expect(botao(alvo, textos.jogos.desfazer)).toBeUndefined();
    expect(botao(alvo, textos.jogos.apagarTodos).disabled).toBe(true);
    expect(document.activeElement).toBe(alvo.querySelector('.titulo-lista'));
    // Outras loterias intactas (inclusive conferidoAte).
    expect(await repo.listar('quina')).toEqual([]);
    expect(await repo.listar('megasena')).toEqual([OUTRAS[0]]);
    expect(await repo.listar('lotofacil')).toEqual([OUTRAS[1]]);

    radio(alvo, 'Mega-Sena').click();
    flushSync();
    await esperarLista(alvo, 1);
    expect(botao(alvo, textos.jogos.apagarTodos).disabled).toBe(false);
  });

  it('sem jogos na loteria, o botão fica desabilitado e não abre diálogo', async () => {
    const alvo = montar(await repoCom(...OUTRAS));
    await vi.waitFor(() => expect(texto(alvo)).toContain(textos.jogos.vazio('Quina')));
    const b = botao(alvo, textos.jogos.apagarTodos);
    expect(b.disabled).toBe(true);
    b.click();
    flushSync();
    expect(dialogo()).toBeNull();
  });

  it('falha de gravação: mensagem de erro e a lista é relida do banco (nada falso na tela)', async () => {
    const repo = await repoCom(...TRES_QUINAS, ...OUTRAS);
    vi.spyOn(repo, 'apagarDaLoteria').mockRejectedValue(new Error('idb'));
    const listar = vi.spyOn(repo, 'listar');
    const alvo = montar(repo);
    await esperarLista(alvo, 3);
    const antes = listar.mock.calls.length;
    const d = await abrir(alvo);
    botao(d, textos.jogos.apagarTodosConfirma(3)).click();
    await vi.waitFor(() => expect(status(alvo)).toBe(textos.jogos.apagarTodosFalhou));
    expect(dialogo()).toBeNull();
    expect(listar.mock.calls.length).toBeGreaterThan(antes); // releu do banco
    expect(cartoes(alvo)).toHaveLength(3);
    expect(await repo.listar()).toHaveLength(5);
    expect(botao(alvo, textos.jogos.apagarTodos).disabled).toBe(false);
  });

  it('Exportar antes baixa o arquivo com TODAS as loterias, mantém a confirmação aberta e não apaga', async () => {
    const blobs: Blob[] = [];
    URL.createObjectURL = vi.fn((b: Blob | MediaSource) => {
      blobs.push(b as Blob);
      return 'blob:teste';
    });
    URL.revokeObjectURL = vi.fn();
    const nomes: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      nomes.push(this.download);
    });
    const repo = await repoCom(...TRES_QUINAS, ...OUTRAS);
    const alvo = montar(repo);
    await esperarLista(alvo, 3);
    const d = await abrir(alvo);
    botao(d, textos.jogos.exportarAntes).click();
    await vi.waitFor(() => expect(blobs).toHaveLength(1));
    const conteudo = JSON.parse(await blobs[0]!.text()) as { jogos: unknown[] };
    expect(conteudo.jogos).toHaveLength(5); // as 3 quinas e as outras 2
    await vi.waitFor(() =>
      expect(texto(dialogo()!.querySelector('[role="status"]'))).toBe(
        textos.jogos.exportado(5, nomes[0]!),
      ),
    );
    expect(dialogo()).not.toBeNull();
    expect(await repo.listar()).toHaveLength(5);
  });

  it('depois de apagar, a conferência da Início não tem mais novidades da loteria', async () => {
    const servidor = new ServidorFalso();
    await servidor.publicarConcursoQuina(7142, [1, 18, 40, 41, 42]);
    const cliente = criarCliente({
      urlBase: URL_BASE_TESTE,
      fetch: servidor.fetch,
      armazenamento: new ArmazenamentoEmMemoria(),
      agora: () => T1,
    });
    await abrirComCache(
      cliente,
      () => undefined,
      () => T1,
      OPCOES_DA_ABERTURA,
    );
    const repo = await repoCom(jogo('a', 'quina', [1, 2, 3, 4, 18], 7141), ...OUTRAS);
    const daQuina = async () =>
      (await calcularNovidades(repo, cliente)).filter((n) => n.slug === 'quina');
    expect(await daQuina()).toHaveLength(1);
    const antesOutras = (await calcularNovidades(repo, cliente)).filter((n) => n.slug !== 'quina');

    const alvo = montar(repo);
    await esperarLista(alvo, 1);
    const d = await abrir(alvo);
    botao(d, textos.jogos.apagarTodosConfirma(1)).click();
    await esperarLista(alvo, 0);
    expect(await daQuina()).toEqual([]);
    // As novidades das outras loterias continuam como estavam.
    expect((await calcularNovidades(repo, cliente)).filter((n) => n.slug !== 'quina')).toEqual(
      antesOutras,
    );
  });
});
