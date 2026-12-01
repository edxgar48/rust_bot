// Teste de componente de Meus jogos (6.3): lista, estado vazio, renomear, apagar com
// confirmação e desfazer, exportar, importar, melhor resultado e avisos.
import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServidorFalso, URL_BASE_TESTE, lerFixtureTexto } from '../../testes/servidor-falso';
import { ArmazenamentoEmMemoria } from '../dados/armazenamento';
import { criarCliente, type OpcoesSincronizacao, type ResultadoCache } from '../dados/cliente';
import { garantirArquivos } from '../dados/sob-demanda';
import type { Slug } from '../dados/tipos';
import { FORMATO_ARQUIVO } from '../jogos/arquivo';
import { criarJogo, type JogoSalvo } from '../jogos/jogo';
import { RepositorioEmMemoria } from '../jogos/repositorio';
import { CHAVE_LOTERIA_GUARDADA } from '../lib/loteria-guardada';
import { textos } from '../lib/textos';
import MeusJogos from './MeusJogos.svelte';

const T1 = new Date('2026-10-14T12:30:00Z');
const QUINA_A = [5, 12, 33, 47, 71];
const QUINA_B = [1, 2, 3, 4, 5, 6];
const MEGA = [1, 2, 3, 4, 5, 6];

const texto = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
const pausa = (ms = 20) => new Promise((ok) => setTimeout(ok, ms));

function jogo(
  id: string,
  loteria: Slug,
  dezenas: number[],
  nome: string | null = null,
  quando = '2026-10-14T12:00:00.000Z',
): JogoSalvo {
  const r = criarJogo({ loteria, dezenas, nome }, id, new Date(quando));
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

/** Fonte com o histórico real já em cache (como depois de abrir a aba Histórico). */
async function fonteComHistorico(): Promise<Fonte> {
  const servidor = new ServidorFalso();
  const cliente = criarCliente({
    urlBase: URL_BASE_TESTE,
    fetch: servidor.fetch,
    armazenamento: new ArmazenamentoEmMemoria(),
    agora: () => T1,
  });
  await garantirArquivos(cliente, { arquivos: ['historico'], loterias: ['quina'] });
  return { lerCache: (o) => cliente.lerCache(o) };
}

let montado: Record<string, unknown> | null = null;
function montar(
  jogos: RepositorioEmMemoria,
  fonte: Fonte = semCache,
  aoConferir: (j: JogoSalvo) => void = () => undefined,
): HTMLElement {
  const alvo = document.createElement('div');
  document.body.appendChild(alvo);
  montado = mount(MeusJogos as unknown as Component<Record<string, unknown>>, {
    target: alvo,
    props: { jogos, fonte, aoConferir },
  });
  flushSync();
  return alvo;
}

const botao = (alvo: ParentNode, rotulo: string) =>
  Array.from(alvo.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === rotulo || b.getAttribute('aria-label')?.startsWith(rotulo),
  ) as HTMLButtonElement;
const radio = (alvo: HTMLElement, rotulo: string) =>
  Array.from(alvo.querySelectorAll<HTMLButtonElement>('[role="radio"]')).find((b) =>
    b.textContent?.includes(rotulo),
  ) as HTMLButtonElement;
const cartoes = (alvo: HTMLElement) => Array.from(alvo.querySelectorAll('.lista > li'));
const status = (alvo: HTMLElement) => texto(alvo.querySelector('.viva [role="status"]'));
const esperarLista = (alvo: HTMLElement, n: number) =>
  vi.waitFor(() => expect(cartoes(alvo)).toHaveLength(n));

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

describe('Meus jogos: aviso, vazio e lista', () => {
  it('estado vazio honesto: diz que não há jogos, orienta e leva a Conferir jogo', async () => {
    const alvo = montar(await repoCom());
    await vi.waitFor(() => expect(texto(alvo)).toContain(textos.jogos.vazio('Quina')));
    expect(texto(alvo)).toContain(textos.jogos.vazioOrienta);
    expect(cartoes(alvo)).toHaveLength(0);
    expect(botao(alvo, textos.jogos.exportar).disabled).toBe(true);
    botao(alvo, textos.jogos.irParaConferir).click();
    expect(location.hash).toBe('#/conferir?loteria=quina');
  });

  it('diz que os jogos ficam só neste aparelho, que limpar os dados do navegador apaga e que exportar é o backup', async () => {
    const alvo = montar(await repoCom());
    const t = texto(alvo);
    expect(t).toContain('só neste aparelho');
    expect(t).toContain('Limpar os dados do navegador apaga os jogos');
    expect(t).toContain('O backup é o arquivo gerado por Exportar');
    expect(t).toContain('não há conta nem nuvem');
    expect(t).toContain('até 10.000 jogos da Lotofácil e 1.000 de cada outra loteria');
    expect(t).not.toMatch(/garant/i);
    expect(t).toContain(textos.avisos.jogoResponsavel);
    expect(t).toContain(textos.avisos.naoPreveConferir);
  });

  it('lista só os jogos da loteria escolhida, do mais recente ao mais antigo, com dezenas e nome', async () => {
    const repo = await repoCom(
      jogo('a', 'quina', QUINA_A, 'Aniversário', '2026-10-10T00:00:00Z'),
      jogo('b', 'quina', QUINA_B.slice(0, 5), null, '2026-10-12T00:00:00Z'),
      jogo('m', 'megasena', MEGA, 'Mega'),
    );
    const alvo = montar(repo);
    await esperarLista(alvo, 2);
    const [primeiro, segundo] = cartoes(alvo);
    expect(texto(primeiro!.querySelector('.nome'))).toBe(textos.jogos.semNome);
    expect(texto(segundo!.querySelector('.nome'))).toBe('Aniversário');
    expect(texto(segundo!.querySelector('.resumo'))).toBe('Quina · 5 dezenas');
    expect(texto(segundo!.querySelector('.so-leitor'))).toBe('Dezenas do jogo: 5, 12, 33, 47, 71.');
    expect(Array.from(segundo!.querySelectorAll('.dezena')).map(texto)).toEqual([
      '05',
      '12',
      '33',
      '47',
      '71',
    ]);
    expect(texto(alvo.querySelector('.titulo-lista'))).toBe('Jogos salvos da Quina: 2 jogos');

    radio(alvo, 'Mega-Sena').click();
    flushSync();
    await esperarLista(alvo, 1);
    expect(texto(cartoes(alvo)[0]!.querySelector('.nome'))).toBe('Mega');
    expect(localStorage.getItem(CHAVE_LOTERIA_GUARDADA)).toBe('megasena');
    expect(location.hash).toBe('#/conferir?loteria=megasena&secao=jogos');
  });

  it('cada botão tem nome acessível que começa pelo texto visível e identifica o jogo', async () => {
    const alvo = montar(await repoCom(jogo('a', 'quina', QUINA_A, 'Aniversário')));
    await esperarLista(alvo, 1);
    const nomes = Array.from(cartoes(alvo)[0]!.querySelectorAll('button')).map((b) => [
      texto(b),
      b.getAttribute('aria-label'),
    ]);
    expect(nomes).toEqual([
      ['Conferir', 'Conferir: Aniversário'],
      ['Renomear', 'Renomear: Aniversário'],
      ['Apagar', 'Apagar: Aniversário'],
    ]);
  });

  it('"Conferir" entrega o jogo à tela pai', async () => {
    const aoConferir = vi.fn();
    const j = jogo('a', 'quina', QUINA_A, 'Aniversário');
    const alvo = montar(await repoCom(j), semCache, aoConferir);
    await esperarLista(alvo, 1);
    botao(cartoes(alvo)[0]!, 'Conferir').click();
    expect(aoConferir).toHaveBeenCalledWith(j);
  });

  it('jogo salvo mostra a data do salvamento', async () => {
    const alvo = montar(await repoCom(jogo('a', 'quina', QUINA_A, null, '2026-10-14T12:30:00Z')));
    await esperarLista(alvo, 1);
    expect(texto(cartoes(alvo)[0]!)).toContain('Salvo em 14/10/2026 09:30');
  });
});

describe('Meus jogos: melhor resultado histórico', () => {
  it('com o histórico em cache mostra o melhor resultado igual ao cálculo independente', async () => {
    const dados = Array.from(
      lerFixtureTexto('quina/historico.json').matchAll(
        /\[(\d+), "\d{4}-\d{2}-\d{2}", \[([\d, ]+)\]\]/g,
      ),
      (m) => ({ concurso: Number(m[1]), dezenas: (m[2] as string).split(',').map(Number) }),
    );
    const acertos = dados.map((c) => c.dezenas.filter((d) => QUINA_A.includes(d)).length);
    const melhor = Math.max(...acertos);
    const recente = dados.filter((_, i) => acertos[i] === melhor).at(-1)!.concurso;

    const alvo = montar(await repoCom(jogo('a', 'quina', QUINA_A)), await fonteComHistorico());
    await esperarLista(alvo, 1);
    await vi.waitFor(() =>
      expect(texto(cartoes(alvo)[0]!.querySelector('.melhor'))).toBe(
        textos.jogos.melhor(melhor, recente),
      ),
    );
  });

  it('sem histórico em cache: omite a linha, sem erro nem aviso', async () => {
    const alvo = montar(await repoCom(jogo('a', 'quina', QUINA_A)), semCache);
    await esperarLista(alvo, 1);
    await pausa();
    expect(alvo.querySelector('.melhor')).toBeNull();
    expect(alvo.querySelector('[role="alert"]')).toBeNull();
  });

  it('cache que falha ao ler: omite a linha e a lista continua', async () => {
    const alvo = montar(await repoCom(jogo('a', 'quina', QUINA_A)), {
      lerCache: async () => {
        throw new Error('banco quebrado');
      },
    });
    await esperarLista(alvo, 1);
    await pausa();
    expect(alvo.querySelector('.melhor')).toBeNull();
    expect(alvo.querySelector('[role="alert"]')).toBeNull();
  });
});

describe('Meus jogos: renomear', () => {
  it('abre o campo com o nome atual e foco; salva, anuncia e atualiza a lista', async () => {
    const repo = await repoCom(jogo('a', 'quina', QUINA_A, 'Antigo'));
    const alvo = montar(repo);
    await esperarLista(alvo, 1);
    botao(cartoes(alvo)[0]!, 'Renomear').click();
    await vi.waitFor(() => expect(alvo.querySelector('.edicao input')).not.toBeNull());
    const campo = alvo.querySelector<HTMLInputElement>('.edicao input')!;
    expect(campo.value).toBe('Antigo');
    expect(campo.maxLength).toBe(40);
    expect(document.activeElement).toBe(campo);
    expect(alvo.querySelector(`label[for="${campo.id}"]`)).not.toBeNull();

    campo.value = '  Novo   nome ';
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    alvo.querySelector('.edicao')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(alvo.querySelector('.edicao')).toBeNull());
    expect(status(alvo)).toBe(textos.jogos.nomeAtualizado);
    expect(texto(cartoes(alvo)[0]!.querySelector('.nome'))).toBe('Novo nome');
    expect((await repo.listar())[0]!.nome).toBe('Novo nome');
  });

  it('nome vazio remove o nome; nome longo demais mostra erro e não grava', async () => {
    const repo = await repoCom(jogo('a', 'quina', QUINA_A, 'Antigo'));
    const alvo = montar(repo);
    await esperarLista(alvo, 1);
    botao(cartoes(alvo)[0]!, 'Renomear').click();
    await vi.waitFor(() => expect(alvo.querySelector('.edicao input')).not.toBeNull());
    const campo = alvo.querySelector<HTMLInputElement>('.edicao input')!;

    campo.value = 'x'.repeat(41);
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    alvo.querySelector('.edicao')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(alvo.querySelector('.edicao [role="alert"]')).not.toBeNull());
    expect(texto(alvo.querySelector('.edicao [role="alert"]'))).toBe(textos.jogos.nomeInvalido(40));
    expect(campo.getAttribute('aria-invalid')).toBe('true');
    expect((await repo.listar())[0]!.nome).toBe('Antigo');

    campo.value = '   ';
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    alvo.querySelector('.edicao')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(alvo.querySelector('.edicao')).toBeNull());
    expect((await repo.listar())[0]!.nome).toBeNull();
    expect(texto(cartoes(alvo)[0]!.querySelector('.nome'))).toBe(textos.jogos.semNome);
  });

  it('Esc e Cancelar descartam a edição', async () => {
    const repo = await repoCom(jogo('a', 'quina', QUINA_A, 'Antigo'));
    const alvo = montar(repo);
    await esperarLista(alvo, 1);
    botao(cartoes(alvo)[0]!, 'Renomear').click();
    await vi.waitFor(() => expect(alvo.querySelector('.edicao input')).not.toBeNull());
    alvo
      .querySelector('.edicao input')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flushSync();
    expect(alvo.querySelector('.edicao')).toBeNull();
    // O foco volta ao botão Renomear que abriu a edição.
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(botao(cartoes(alvo)[0]!, 'Renomear')),
    );

    botao(cartoes(alvo)[0]!, 'Renomear').click();
    await vi.waitFor(() => expect(alvo.querySelector('.edicao input')).not.toBeNull());
    botao(alvo, textos.jogos.cancelar).click();
    flushSync();
    expect(alvo.querySelector('.edicao')).toBeNull();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(botao(cartoes(alvo)[0]!, 'Renomear')),
    );
    expect((await repo.listar())[0]!.nome).toBe('Antigo');
  });

  it('salvar o nome devolve o foco ao botão Renomear', async () => {
    const alvo = montar(await repoCom(jogo('a', 'quina', QUINA_A, 'Antigo')));
    await esperarLista(alvo, 1);
    botao(cartoes(alvo)[0]!, 'Renomear').click();
    await vi.waitFor(() => expect(alvo.querySelector('.edicao input')).not.toBeNull());
    alvo.querySelector('.edicao')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(alvo.querySelector('.edicao')).toBeNull());
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(botao(cartoes(alvo)[0]!, 'Renomear')),
    );
  });
});

describe('Meus jogos: apagar com confirmação e desfazer', () => {
  it('pede confirmação em diálogo; cancelar mantém o jogo e devolve o foco ao botão', async () => {
    const repo = await repoCom(jogo('a', 'quina', QUINA_A, 'Aniversário'));
    const alvo = montar(repo);
    await esperarLista(alvo, 1);
    const apagar = botao(cartoes(alvo)[0]!, 'Apagar');
    apagar.focus();
    apagar.click();
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull());
    const dialogo = document.querySelector('[role="dialog"]')!;
    expect(dialogo.getAttribute('aria-modal')).toBe('true');
    expect(texto(dialogo)).toContain(textos.jogos.confirmaTitulo);
    expect(texto(dialogo)).toContain('Aniversário');
    expect(texto(dialogo)).toContain('não há outra cópia');
    expect(await repo.listar()).toHaveLength(1);

    botao(dialogo, textos.jogos.cancelar).click();
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
    expect(await repo.listar()).toHaveLength(1);
    expect(document.activeElement).toBe(apagar);
  });

  it('Esc fecha o diálogo sem apagar', async () => {
    const repo = await repoCom(jogo('a', 'quina', QUINA_A));
    const alvo = montar(repo);
    await esperarLista(alvo, 1);
    botao(cartoes(alvo)[0]!, 'Apagar').click();
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull());
    document
      .querySelector('[role="dialog"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
    expect(await repo.listar()).toHaveLength(1);
  });

  it('confirmar apaga, anuncia, e "Desfazer" traz o mesmo jogo de volta', async () => {
    const original = jogo('a', 'quina', QUINA_A, 'Aniversário');
    const repo = await repoCom(original, jogo('b', 'quina', [10, 20, 30, 40, 50]));
    const alvo = montar(repo);
    await esperarLista(alvo, 2);
    const idx = cartoes(alvo).findIndex((c) => texto(c.querySelector('.nome')) === 'Aniversário');
    botao(cartoes(alvo)[idx]!, 'Apagar').click();
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull());
    botao(document.querySelector('[role="dialog"]')!, textos.jogos.confirmaApagar).click();
    await esperarLista(alvo, 1);
    expect(status(alvo)).toBe(textos.jogos.apagado);
    expect(await repo.listar()).toHaveLength(1);
    expect(document.activeElement).toBe(alvo.querySelector('.titulo-lista'));

    botao(alvo, textos.jogos.desfazer).click();
    await esperarLista(alvo, 2);
    expect(status(alvo)).toBe(textos.jogos.desfeito);
    expect(botao(alvo, textos.jogos.desfazer)).toBeUndefined();
    expect((await repo.listar()).find((j) => j.id === 'a')).toEqual(original);
  });
});

describe('Meus jogos: exportar', () => {
  function espiarDownload() {
    const blobs: Blob[] = [];
    const nomes: string[] = [];
    URL.createObjectURL = vi.fn((b: Blob | MediaSource) => {
      blobs.push(b as Blob);
      return 'blob:teste';
    });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      nomes.push(this.download);
    });
    return { blobs, nomes };
  }

  it('baixa um arquivo JSON versionado com todos os jogos (de todas as loterias) e anuncia', async () => {
    const { blobs, nomes } = espiarDownload();
    const repo = await repoCom(
      jogo('a', 'quina', QUINA_A, 'Aniversário'),
      jogo('m', 'megasena', MEGA),
    );
    const alvo = montar(repo);
    await esperarLista(alvo, 1);
    botao(alvo, textos.jogos.exportar).click();
    await vi.waitFor(() => expect(blobs).toHaveLength(1));
    expect(nomes[0]).toMatch(/^jogos-forca-loterias-\d{4}-\d{2}-\d{2}\.json$/);
    expect(blobs[0]!.type).toContain('application/json');
    const conteudo = JSON.parse(await blobs[0]!.text()) as { formato: string; jogos: unknown[] };
    expect(conteudo.formato).toBe(FORMATO_ARQUIVO);
    expect(conteudo.jogos).toHaveLength(2);
    await vi.waitFor(() => expect(status(alvo)).toBe(textos.jogos.exportado(2, nomes[0]!)));
  });

  it('sem jogos, o botão fica desabilitado e nada é baixado', async () => {
    const { blobs } = espiarDownload();
    const alvo = montar(await repoCom());
    await vi.waitFor(() => expect(texto(alvo)).toContain(textos.jogos.vazio('Quina')));
    const exportar = botao(alvo, textos.jogos.exportar);
    expect(exportar.disabled).toBe(true);
    exportar.click();
    expect(blobs).toHaveLength(0);
  });
});

describe('Meus jogos: importar', () => {
  async function importar(alvo: HTMLElement, conteudo: string, nome = 'jogos.json') {
    const campo = alvo.querySelector<HTMLInputElement>('input[type="file"]')!;
    const arquivo = new File([conteudo], nome, { type: 'application/json' });
    Object.defineProperty(campo, 'files', { value: [arquivo], configurable: true });
    campo.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(status(alvo)).not.toBe(''));
    await pausa();
  }
  const arquivoCom = (itens: unknown[]) =>
    JSON.stringify({ formato: FORMATO_ARQUIVO, versao: 1, jogos: itens });

  it('o botão Importar abre o seletor de arquivo (campo escondido do teclado e do leitor de tela)', async () => {
    const alvo = montar(await repoCom());
    const campo = alvo.querySelector<HTMLInputElement>('input[type="file"]')!;
    const abrir = vi.spyOn(campo, 'click');
    botao(alvo, textos.jogos.importar).click();
    expect(abrir).toHaveBeenCalled();
    expect(campo.accept).toContain('.json');
    expect(campo.getAttribute('aria-hidden')).toBe('true');
  });

  it('importa, não duplica o que já existe e relata entraram, ignorados e inválidos', async () => {
    const repo = await repoCom(jogo('a', 'quina', QUINA_A, 'Já tenho'));
    const alvo = montar(repo);
    await esperarLista(alvo, 1);
    await importar(
      alvo,
      arquivoCom([
        { ...jogo('x', 'quina', QUINA_A, 'Igual'), extra: 1 },
        jogo('y', 'quina', [10, 20, 30, 40, 50], 'Novo'),
        { id: 'z', loteria: 'quina', dezenas: [1, 2] },
        'lixo',
      ]),
    );
    expect(status(alvo)).toBe(textos.jogos.resultadoImportacao(1, 1, 2));
    expect(status(alvo)).toBe('1 jogo importado; 1 ignorado, pois já estava salvo; 2 inválidos.');
    await esperarLista(alvo, 2);
    expect((await repo.listar()).map((j) => j.nome).sort()).toEqual(['Já tenho', 'Novo']);
  });

  it('importa jogos de outra loteria e a lista mostra ao trocar de loteria', async () => {
    const repo = await repoCom();
    const alvo = montar(repo);
    await importar(alvo, arquivoCom([jogo('m', 'megasena', MEGA, 'Mega')]));
    expect(status(alvo)).toBe(textos.jogos.resultadoImportacao(1, 0, 0));
    expect(cartoes(alvo)).toHaveLength(0); // a lista é da Quina
    radio(alvo, 'Mega-Sena').click();
    flushSync();
    await esperarLista(alvo, 1);
  });

  it.each([
    ['malformado', '{"formato": "forca', 'malformado'],
    ['outro formato', JSON.stringify({ qualquer: 1 }), 'formato'],
    ['versão futura', JSON.stringify({ formato: FORMATO_ARQUIVO, versao: 7, jogos: [] }), 'versao'],
  ] as const)(
    'arquivo %s é recusado com mensagem e não altera nada',
    async (_n, conteudo, motivo) => {
      const repo = await repoCom(jogo('a', 'quina', QUINA_A, 'Intacto'));
      const alvo = montar(repo);
      await esperarLista(alvo, 1);
      const antes = await repo.listar();
      await importar(alvo, conteudo);
      expect(status(alvo)).toBe(textos.jogos.recusa[motivo]);
      expect(alvo.querySelector('.viva [data-tipo="erro"]')).not.toBeNull();
      expect(await repo.listar()).toEqual(antes);
      expect(cartoes(alvo)).toHaveLength(1);
    },
  );

  it('o seletor é limpo depois de usar, para poder escolher o mesmo arquivo de novo', async () => {
    const alvo = montar(await repoCom());
    await importar(alvo, arquivoCom([]));
    const campo = alvo.querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(campo.value).toBe('');
  });
});

describe('Meus jogos: falhas do armazenamento', () => {
  it('leitura que falha mostra o erro, não "Nenhum jogo salvo", e bloqueia Exportar; tentar de novo recupera', async () => {
    const repo = await repoCom(jogo('a', 'quina', QUINA_A));
    const listar = vi.spyOn(repo, 'listar').mockRejectedValueOnce(new Error('idb'));
    const alvo = montar(repo);
    await vi.waitFor(() => expect(texto(alvo)).toContain(textos.jogos.falhaListar));
    expect(texto(alvo)).not.toContain(textos.jogos.vazio('Quina'));
    expect(alvo.querySelector('[role="alert"]')).not.toBeNull();
    expect(alvo.querySelector('.lista')).toBeNull();
    expect(botao(alvo, textos.jogos.exportar).disabled).toBe(true);
    // Não é o aviso de armazenamento volátil (modo privado).
    expect(texto(alvo)).not.toContain(textos.jogos.volatil);

    botao(alvo, textos.jogos.tentarDeNovo).click();
    await esperarLista(alvo, 1);
    expect(listar).toHaveBeenCalledTimes(2);
    expect(texto(alvo)).not.toContain(textos.jogos.falhaListar);
    expect(botao(alvo, textos.jogos.exportar).disabled).toBe(false);
  });

  it('apagar que falha usa o texto próprio e o jogo continua na lista', async () => {
    const repo = await repoCom(jogo('a', 'quina', QUINA_A));
    vi.spyOn(repo, 'apagar').mockRejectedValue(new Error('idb'));
    const alvo = montar(repo);
    await esperarLista(alvo, 1);
    botao(cartoes(alvo)[0]!, 'Apagar').click();
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull());
    botao(document.querySelector('[role="dialog"]')!, textos.jogos.confirmaApagar).click();
    await vi.waitFor(() => expect(status(alvo)).toBe(textos.jogos.apagarFalhou));
    expect(cartoes(alvo)).toHaveLength(1);
    expect(textos.jogos.apagarFalhou).not.toBe(textos.jogos.falhaListar);
  });

  it('desfazer que falha usa o texto próprio', async () => {
    const repo = await repoCom(jogo('a', 'quina', QUINA_A));
    const alvo = montar(repo);
    await esperarLista(alvo, 1);
    botao(cartoes(alvo)[0]!, 'Apagar').click();
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull());
    botao(document.querySelector('[role="dialog"]')!, textos.jogos.confirmaApagar).click();
    await vi.waitFor(() => expect(botao(alvo, textos.jogos.desfazer)).toBeTruthy());
    vi.spyOn(repo, 'gravar').mockRejectedValue(new Error('idb'));
    botao(alvo, textos.jogos.desfazer).click();
    await vi.waitFor(() => expect(status(alvo)).toBe(textos.jogos.desfazerFalhou));
    expect(textos.jogos.desfazerFalhou).not.toBe(textos.jogos.falhaListar);
  });
});

describe('Meus jogos: muitos jogos', () => {
  /** Três dezenas que variam com `i` (até 4.096 combinações distintas) e as demais fixas. */
  const dezenasDistintas = (i: number, fixas: number[]): number[] => [
    (i % 16) + 1,
    17 + ((i >> 4) % 16),
    33 + ((i >> 8) % 16),
    ...fixas,
  ];
  const jogosDeQuina = (quantidade: number): JogoSalvo[] =>
    Array.from({ length: quantidade }, (_, i) =>
      jogo(
        `j${i}`,
        'quina',
        dezenasDistintas(i, [60, 70, 75]),
        null,
        `2026-10-14T12:${String(i % 60).padStart(2, '0')}:00.000Z`,
      ),
    );

  it('mostra uma página por vez (25 jogos), diz onde está e navega entre as páginas', async () => {
    const alvo = montar(await repoCom(...jogosDeQuina(120)));
    await esperarLista(alvo, 25);
    expect(texto(alvo.querySelector('.titulo-lista'))).toBe(textos.jogos.lista('Quina', 120));
    const navs = alvo.querySelectorAll('nav.paginacao');
    expect(navs).toHaveLength(2); // acima e abaixo da lista
    expect(texto(navs[0])).toContain(textos.jogos.paginacao.faixa(1, 25, 120));
    expect(texto(navs[0])).toContain(textos.jogos.paginacao.posicao(1, 5));
    expect(botao(alvo, textos.jogos.paginacao.anterior).disabled).toBe(true);
    expect(botao(alvo, textos.jogos.paginacao.primeira).disabled).toBe(true);
    botao(alvo, textos.jogos.paginacao.proxima).click();
    await vi.waitFor(() =>
      expect(texto(alvo.querySelector('nav.paginacao'))).toContain(
        textos.jogos.paginacao.faixa(26, 50, 120),
      ),
    );
    expect(cartoes(alvo)).toHaveLength(25);
    botao(alvo, textos.jogos.paginacao.ultima).click();
    await esperarLista(alvo, 20);
    expect(texto(alvo.querySelector('nav.paginacao'))).toContain(
      textos.jogos.paginacao.faixa(101, 120, 120),
    );
    expect(botao(alvo, textos.jogos.paginacao.proxima).disabled).toBe(true);
    expect(botao(alvo, textos.jogos.paginacao.ultima).disabled).toBe(true);
    botao(alvo, textos.jogos.paginacao.anterior).click();
    await esperarLista(alvo, 25);
    botao(alvo, textos.jogos.paginacao.primeira).click();
    await vi.waitFor(() =>
      expect(texto(alvo.querySelector('nav.paginacao'))).toContain(
        textos.jogos.paginacao.faixa(1, 25, 120),
      ),
    );
  });

  it('"Ir para a página" leva à página digitada; fora do intervalo vai à primeira ou à última', async () => {
    const alvo = montar(await repoCom(...jogosDeQuina(120)));
    await esperarLista(alvo, 25);
    const campo = alvo.querySelector<HTMLInputElement>('.ir-pagina input')!;
    expect(alvo.querySelector('.ir-pagina label')!.getAttribute('for')).toBe(campo.id);
    const ir = (valor: string) => {
      campo.value = valor;
      campo.dispatchEvent(new Event('input', { bubbles: true }));
      flushSync();
      botao(alvo, textos.jogos.paginacao.ir).click();
    };
    ir('3');
    await vi.waitFor(() =>
      expect(texto(alvo.querySelector('nav.paginacao'))).toContain(
        textos.jogos.paginacao.faixa(51, 75, 120),
      ),
    );
    ir('99');
    await esperarLista(alvo, 20);
    ir('0');
    await esperarLista(alvo, 25);
    expect(texto(alvo.querySelector('nav.paginacao'))).toContain(
      textos.jogos.paginacao.posicao(1, 5),
    );
  });

  it('até 25 jogos: sem navegação por páginas', async () => {
    const alvo = montar(await repoCom(...jogosDeQuina(25)));
    await esperarLista(alvo, 25);
    expect(alvo.querySelector('nav.paginacao')).toBeNull();
  });

  it('poucas páginas (até 4): navega, mas sem o campo "Ir para a página"', async () => {
    const alvo = montar(await repoCom(...jogosDeQuina(100)));
    await esperarLista(alvo, 25);
    expect(alvo.querySelector('nav.paginacao')).not.toBeNull();
    expect(alvo.querySelector('.ir-pagina')).toBeNull();
  });

  it('apagar o único jogo da última página volta para a página anterior (nunca página vazia)', async () => {
    const alvo = montar(await repoCom(...jogosDeQuina(26)));
    await esperarLista(alvo, 25);
    botao(alvo, textos.jogos.paginacao.ultima).click();
    await esperarLista(alvo, 1);
    botao(cartoes(alvo)[0]!, 'Apagar').click();
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull());
    botao(document.querySelector('[role="dialog"]')!, textos.jogos.confirmaApagar).click();
    await esperarLista(alvo, 25);
    expect(alvo.querySelector('nav.paginacao')).toBeNull();
  });

  it('trocar de página leva o foco ao título da lista', async () => {
    const alvo = montar(await repoCom(...jogosDeQuina(60)));
    await esperarLista(alvo, 25);
    botao(alvo, textos.jogos.paginacao.proxima).click();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(alvo.querySelector('.titulo-lista')),
    );
  });

  it('calcula o melhor resultado dos jogos de cada página, aos poucos e igual ao cálculo independente', async () => {
    const dados = Array.from(
      lerFixtureTexto('quina/historico.json').matchAll(
        /\[(\d+), "\d{4}-\d{2}-\d{2}", \[([\d, ]+)\]\]/g,
      ),
      (m) => (m[2] as string).split(',').map(Number),
    );
    const alvo = montar(await repoCom(...jogosDeQuina(60)), await fonteComHistorico());
    await esperarLista(alvo, 25);
    const conferirPagina = async (esperados: number) => {
      await vi.waitFor(() => expect(alvo.querySelectorAll('.melhor')).toHaveLength(esperados));
      for (const c of cartoes(alvo)) {
        const dezenas = Array.from(c.querySelectorAll('.dezena'), (e) => Number(e.textContent));
        const melhor = Math.max(...dados.map((d) => d.filter((x) => dezenas.includes(x)).length));
        expect(texto(c.querySelector('.melhor'))).toContain(
          `${melhor} ${melhor === 1 ? 'acerto' : 'acertos'}`,
        );
      }
    };
    await conferirPagina(25);
    botao(alvo, textos.jogos.paginacao.ultima).click();
    await esperarLista(alvo, 10);
    await conferirPagina(10);
  });

  it('trocar de loteria volta para a primeira página', async () => {
    const quina = jogosDeQuina(60);
    const mega = Array.from({ length: 60 }, (_, i) =>
      jogo(`m${i}`, 'megasena', dezenasDistintas(i, [50, 55, 59]), null),
    );
    const alvo = montar(await repoCom(...quina, ...mega));
    await esperarLista(alvo, 25);
    botao(alvo, textos.jogos.paginacao.ultima).click();
    await esperarLista(alvo, 10);
    radio(alvo, textos.loterias.megasena).click();
    await esperarLista(alvo, 25);
    expect(texto(alvo.querySelector('nav.paginacao'))).toContain(
      textos.jogos.paginacao.posicao(1, 3),
    );
  });
});

describe('Meus jogos: troca de loteria durante a leitura do histórico', () => {
  it('a resposta atrasada da loteria anterior não vira o histórico da loteria atual', async () => {
    // Quina pendente; troca para a Lotofácil; só então a Quina responde (com o histórico da Quina).
    const real = await fonteComHistorico();
    const cacheQuina = await real.lerCache({
      arquivos: ['historico', 'ultimo'],
      loterias: ['quina'],
    });
    let responderQuina: (c: ResultadoCache | null) => void = () => undefined;
    const quinaPendente = new Promise<ResultadoCache | null>((ok) => (responderQuina = ok));
    const fonte: Fonte = {
      lerCache: (o) => (o.loterias?.includes('quina') ? quinaPendente : Promise.resolve(null)),
    };
    const lotofacil = jogo(
      'lf',
      'lotofacil',
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
      'Lotofácil',
    );
    const alvo = montar(await repoCom(jogo('q', 'quina', QUINA_A), lotofacil), fonte);
    await esperarLista(alvo, 1);
    radio(alvo, textos.loterias.lotofacil).click();
    await vi.waitFor(() =>
      expect(texto(alvo.querySelector('.titulo-lista'))).toContain('Lotofácil'),
    );
    responderQuina(cacheQuina);
    await pausa(150);
    // Sem histórico da Lotofácil, o jogo dela não pode ter "melhor resultado" (viria do da Quina).
    expect(alvo.querySelectorAll('.melhor')).toHaveLength(0);
    expect(alvo.querySelector('.novidade')).toBeNull();
  });
});

describe('Meus jogos: armazenamento volátil', () => {
  it('avisa (com alerta) quando o navegador não guarda os jogos neste aparelho', async () => {
    const repo = await repoCom(jogo('a', 'quina', QUINA_A));
    Object.defineProperty(repo, 'aviso', { value: 'IndexedDB indisponível', configurable: true });
    const alvo = montar(repo);
    await esperarLista(alvo, 1);
    expect(texto(alvo.querySelector('[role="alert"]'))).toContain(textos.jogos.volatil);
  });

  it('armazenamento normal: nenhum alerta', async () => {
    const alvo = montar(await repoCom(jogo('a', 'quina', QUINA_A)));
    await esperarLista(alvo, 1);
    expect(alvo.querySelector('[role="alert"]')).toBeNull();
  });
});
