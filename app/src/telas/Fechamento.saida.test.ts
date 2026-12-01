// Tela Fechamento: saída (9.5). Salvar em Meus jogos (teto de 10.000 da Lotofácil avisado antes de gravar),
// exportar como texto e conferir contra o histórico. Fixtures reais, repositório em memória, sem rede.
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  alertas,
  bola,
  botao,
  combinacoes,
  criarFonte,
  desmontar,
  faixa,
  historicoCru,
  montar,
  mostrarResultado,
  repoComLotofacil,
  repoComQuina,
  resultadoCom,
  secaoEl,
  T1,
  t,
  texto,
  universoEl,
} from '../../testes/apoio-fechamento';
import { ServidorFalso } from '../../testes/servidor-falso';
import { ArmazenamentoEmMemoria } from '../dados/armazenamento';
import * as nucleo from '../fechamento';
import {
  gerarFechamento,
  nomeDoArquivoFechamento,
  nomeDoJogoSalvo,
  textoDoFechamento,
} from '../fechamento';
import { criarJogo } from '../jogos/jogo';
import { RepositorioEmMemoria, type RepositorioJogos } from '../jogos/repositorio';
import { textos } from '../lib/textos';
import { limparEstadoFechamento } from './estado-fechamento';

vi.mock('../fechamento', async (original) => {
  const real = await original<typeof import('../fechamento')>();
  return { ...real, executarFechamento: vi.fn(real.executarFechamento) };
});

const executar = vi.mocked(nucleo.executarFechamento);
const executarReal = executar.getMockImplementation()!;

let servidor = new ServidorFalso();

beforeEach(() => {
  localStorage.clear();
  limparEstadoFechamento();
  servidor = new ServidorFalso();
  executar.mockImplementation(executarReal);
});

afterEach(() => {
  desmontar();
  limparEstadoFechamento();
  vi.useRealTimers();
  vi.restoreAllMocks();
  location.hash = '';
});

const DATA = new Date(2026, 10, 25, 12, 0, 0);
/** Só o relógio (Date) é congelado; timers e promessas seguem reais. */
function congelarData(): void {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(DATA);
}

describe('Fechamento: salvar em Meus jogos (9.5a)', () => {
  const s = textos.fechamento.saida.salvar;
  const salvarSecao = (alvo: HTMLElement) => secaoEl(alvo, 'titulo-salvar');
  const status = (alvo: HTMLElement) => texto(salvarSecao(alvo).querySelector('.status'));
  const nomes = async (repo: RepositorioJogos) =>
    (await repo.listar('lotofacil')).map((j) => j.nome);
  const confirmar = (alvo: HTMLElement) => botao(alvo, s.confirmar);

  beforeEach(congelarData);

  it('mostra quanto cabe ANTES de gravar; só grava ao confirmar, com nomes "Fechamento <data> #n"', async () => {
    const repo = new RepositorioEmMemoria();
    const alvo = montar(servidor, { jogos: repo });
    await mostrarResultado(alvo, resultadoCom(combinacoes(21, 15, 12)));

    botao(alvo, s.botao(12))!.click();
    await vi.waitFor(() => expect(confirmar(alvo)).toBeDefined());
    expect(texto(salvarSecao(alvo))).toContain(s.resumo(12, 0, 12, 10000));
    expect(await repo.listar()).toHaveLength(0); // nada gravado ainda

    confirmar(alvo)!.click();
    await vi.waitFor(() => expect(status(alvo)).toContain('12 jogos salvos'));
    expect(status(alvo)).toBe(s.salvo(12, 'Fechamento 2026-11-25 #1', 'Fechamento 2026-11-25 #12'));
    expect(await nomes(repo)).toEqual(
      Array.from({ length: 12 }, (_, i) => nomeDoJogoSalvo(DATA, i + 1)),
    );
    const salvos = await repo.listar();
    expect(salvos.every((j) => j.loteria === 'lotofacil' && j.dezenas.length === 15)).toBe(true);
    // O jogo nasce conferido até o último concurso que o app conhece (tabela da fixture: 3803).
    expect(salvos.every((j) => j.conferidoAte === 3803)).toBe(true);
    // Depois de salvar, o caminho para Meus jogos.
    expect(salvarSecao(alvo).querySelector('a')!.getAttribute('href')).toBe(
      '#/conferir?loteria=lotofacil&secao=jogos',
    );
    expect(confirmar(alvo)).toBeUndefined();
  });

  it('cancelar não grava nada', async () => {
    const repo = new RepositorioEmMemoria();
    const alvo = montar(servidor, { jogos: repo });
    await mostrarResultado(alvo, resultadoCom(combinacoes(21, 15, 3)));
    botao(alvo, s.botao(3))!.click();
    await vi.waitFor(() => expect(botao(alvo, s.cancelar)).toBeDefined());
    botao(alvo, s.cancelar)!.click();
    flushSync();
    expect(botao(alvo, s.botao(3))).toBeDefined();
    expect(await repo.listar()).toHaveLength(0);
  });

  it('se todos já estão salvos, avisa e não grava de novo', async () => {
    const repo = new RepositorioEmMemoria();
    const alvo = montar(servidor, { jogos: repo });
    await mostrarResultado(alvo, resultadoCom(combinacoes(21, 15, 4)));
    botao(alvo, s.botao(4))!.click();
    await vi.waitFor(() => expect(confirmar(alvo)).toBeDefined());
    confirmar(alvo)!.click();
    await vi.waitFor(() => expect(status(alvo)).toContain('4 jogos salvos'));

    botao(alvo, s.botao(4))!.click();
    await vi.waitFor(() => expect(status(alvo)).toBe(s.nenhumNovo(4)));
    expect(confirmar(alvo)).toBeUndefined();
    expect(await repo.listar()).toHaveLength(4);
  });

  it('parte já salva: o resumo diz quantos serão pulados', async () => {
    const repo = new RepositorioEmMemoria();
    const jogos = combinacoes(21, 15, 6);
    const ja = criarJogo({ loteria: 'lotofacil', dezenas: jogos[2]!, nome: 'Meu' }, 'meu', T1);
    if (!ja.ok) throw new Error('inválido');
    await repo.gravar([ja.valor]);
    const alvo = montar(servidor, { jogos: repo });
    await mostrarResultado(alvo, resultadoCom(jogos));
    botao(alvo, s.botao(6))!.click();
    await vi.waitFor(() => expect(confirmar(alvo)).toBeDefined());
    expect(texto(salvarSecao(alvo))).toContain(s.resumo(5, 1, 6, 10000));
    confirmar(alvo)!.click();
    await vi.waitFor(() => expect(status(alvo)).toContain('5 jogos salvos'));
    expect(await repo.listar()).toHaveLength(6);
  });

  it('no limite exato (9.999 + 1 = 10.000) cabe e grava', async () => {
    const repo = await repoComLotofacil(9999);
    const alvo = montar(servidor, { jogos: repo });
    await mostrarResultado(alvo, resultadoCom(combinacoes(21, 15, 1)));
    botao(alvo, s.botao(1))!.click();
    await vi.waitFor(() => expect(confirmar(alvo)).toBeDefined());
    expect(texto(salvarSecao(alvo))).toContain(s.resumo(1, 0, 10000, 10000));
    confirmar(alvo)!.click();
    await vi.waitFor(() => expect(status(alvo)).toContain('1 jogo salvo'));
    expect(await repo.listar('lotofacil')).toHaveLength(10000);
  }, 30000);

  it('um lote de 10.000 jogos num repositório vazio cabe inteiro', async () => {
    const repo = new RepositorioEmMemoria();
    const alvo = montar(servidor, { jogos: repo });
    await mostrarResultado(alvo, resultadoCom(combinacoes(21, 15, 10000)));
    botao(alvo, s.botao(10000))!.click();
    await vi.waitFor(() => expect(confirmar(alvo)).toBeDefined(), { timeout: 20000 });
    expect(texto(salvarSecao(alvo))).toContain(s.resumo(10000, 0, 10000, 10000));
    confirmar(alvo)!.click();
    await vi.waitFor(() => expect(status(alvo)).toContain('10.000 jogos salvos'), {
      timeout: 20000,
    });
    expect(await repo.listar()).toHaveLength(10000);
  }, 60000);

  it('o teto é por loteria: 1.000 jogos da Quina não ocupam espaço da Lotofácil', async () => {
    const repo = await repoComQuina(1000);
    const alvo = montar(servidor, { jogos: repo });
    await mostrarResultado(alvo, resultadoCom(combinacoes(21, 15, 10)));
    botao(alvo, s.botao(10))!.click();
    await vi.waitFor(() => expect(confirmar(alvo)).toBeDefined());
    expect(texto(salvarSecao(alvo))).toContain(s.resumo(10, 0, 10, 10000));
    expect(alertas(alvo)).toEqual([]);
    confirmar(alvo)!.click();
    await vi.waitFor(() => expect(status(alvo)).toContain('10 jogos salvos'));
    expect(await repo.listar('quina')).toHaveLength(1000);
    expect(await repo.listar('lotofacil')).toHaveLength(10);
  });

  it('o texto de ajuda cita o teto por loteria', async () => {
    const alvo = montar(servidor, { jogos: new RepositorioEmMemoria() });
    await mostrarResultado(alvo, resultadoCom(combinacoes(21, 15, 2)));
    const ajuda = texto(salvarSecao(alvo));
    expect(ajuda).toContain('até 10.000 jogos da Lotofácil e 1.000 de cada outra loteria');
    expect(ajuda).not.toMatch(/garant/i);
    expect(ajuda).not.toContain('somando todas as loterias');
  });

  it('não cabe (9.995 + 10): avisa ANTES, não grava nada e só oferece salvar os que cabem', async () => {
    const repo = await repoComLotofacil(9995);
    const alvo = montar(servidor, { jogos: repo });
    await mostrarResultado(alvo, resultadoCom(combinacoes(21, 15, 10)));
    botao(alvo, s.botao(10))!.click();
    await vi.waitFor(() => expect(botao(alvo, s.soOsQueCabem(5))).toBeDefined());
    expect(alertas(alvo).join(' ')).toContain(s.naoCabe(10, 9995, 10000, 5));
    expect(alertas(alvo).join(' ')).toContain(s.orientaApagar);
    // Não oferece o "confirmar tudo" e nada foi gravado.
    expect(confirmar(alvo)).toBeUndefined();
    expect(await repo.listar()).toHaveLength(9995);

    botao(alvo, s.soOsQueCabem(5))!.click();
    await vi.waitFor(() => expect(status(alvo)).toContain('5 jogos salvos'));
    expect(status(alvo)).toContain(s.salvoParcial(5));
    expect((await nomes(repo)).filter((n) => n?.startsWith('Fechamento'))).toEqual(
      Array.from({ length: 5 }, (_, i) => nomeDoJogoSalvo(DATA, i + 1)),
    );
    expect(await repo.listar()).toHaveLength(10000);
  }, 30000);

  it('10.001 jogos: aviso, nada gravado; dá para cancelar sem efeito', async () => {
    const repo = new RepositorioEmMemoria();
    const alvo = montar(servidor, { jogos: repo });
    await mostrarResultado(alvo, resultadoCom(combinacoes(21, 15, 10001)));
    botao(alvo, s.botao(10001))!.click();
    await vi.waitFor(() => expect(botao(alvo, s.soOsQueCabem(10000))).toBeDefined(), {
      timeout: 20000,
    });
    expect(alertas(alvo).join(' ')).toContain(s.naoCabe(10001, 0, 10000, 10000));
    expect(await repo.listar()).toHaveLength(0);
    botao(alvo, s.cancelar)!.click();
    flushSync();
    expect(await repo.listar()).toHaveLength(0);
  }, 60000);

  it('Lotofácil cheia (10.000): avisa que nada cabe e não oferece salvar', async () => {
    const repo = await repoComLotofacil(10000);
    const alvo = montar(servidor, { jogos: repo });
    await mostrarResultado(alvo, resultadoCom(combinacoes(21, 15, 3)));
    botao(alvo, s.botao(3))!.click();
    await vi.waitFor(() => expect(botao(alvo, s.cancelar)).toBeDefined());
    expect(alertas(alvo).join(' ')).toContain(s.naoCabe(3, 10000, 10000, 0));
    expect(confirmar(alvo)).toBeUndefined();
    expect(
      Array.from(alvo.querySelectorAll('button')).some((b) => texto(b).startsWith('Salvar só')),
    ).toBe(false);
    expect(await repo.listar()).toHaveLength(10000);
  }, 30000);

  it('o espaço mudou entre o aviso e a confirmação: nada é gravado e a tela avisa', async () => {
    const repo = await repoComLotofacil(9990);
    const alvo = montar(servidor, { jogos: repo });
    await mostrarResultado(alvo, resultadoCom(combinacoes(21, 15, 10)));
    botao(alvo, s.botao(10))!.click();
    await vi.waitFor(() => expect(confirmar(alvo)).toBeDefined());
    // Outra aba enche a Lotofácil enquanto a pessoa lê o aviso (dezena 25 em todos, como os já salvos).
    const extras = combinacoes(24, 14, 9991)
      .slice(9990)
      .map((d, i) => {
        const c = criarJogo({ loteria: 'lotofacil', dezenas: [...d, 25], nome: null }, `x${i}`, T1);
        if (!c.ok) throw new Error('inválido');
        return c.valor;
      });
    await repo.gravar(extras.slice(0, 1));
    confirmar(alvo)!.click();
    await vi.waitFor(() => expect(status(alvo)).toContain(s.mudouEspaco));
    expect(await repo.listar('lotofacil')).toHaveLength(9991);
  }, 30000);

  it('falha ao gravar: mensagem de erro, nada gravado e a tela continua usável', async () => {
    const base = new RepositorioEmMemoria();
    const repo: RepositorioJogos = {
      listar: (l) => base.listar(l),
      listarIds: () => base.listarIds(),
      renomear: (i, n) => base.renomear(i, n),
      apagar: (i) => base.apagar(i),
      apagarDaLoteria: (l) => base.apagarDaLoteria(l),
      avancarMarcas: (m, p) => base.avancarMarcas(m, p),
      gravar: async () => {
        throw new Error('disco cheio');
      },
    };
    const alvo = montar(servidor, { jogos: repo });
    await mostrarResultado(alvo, resultadoCom(combinacoes(21, 15, 2)));
    botao(alvo, s.botao(2))!.click();
    await vi.waitFor(() => expect(confirmar(alvo)).toBeDefined());
    confirmar(alvo)!.click();
    await vi.waitFor(() => expect(status(alvo)).toContain(s.falhou));
    expect(texto(alvo)).not.toContain('disco cheio');
    expect(await base.listar()).toHaveLength(0);
    expect(botao(alvo, s.botao(2))!.disabled).toBe(false);
  });

  it('editar uma escolha apaga o resultado e a oferta de salvar', async () => {
    const alvo = montar(servidor);
    await mostrarResultado(alvo, resultadoCom(combinacoes(21, 15, 2)));
    expect(botao(alvo, s.botao(2))).toBeDefined();
    bola(universoEl(alvo), 16).click();
    flushSync();
    expect(botao(alvo, s.botao(2))).toBeUndefined();
  });
});

describe('Fechamento: exportar como texto (9.5b)', () => {
  const x = textos.fechamento.saida.exportar;
  const statusExportar = (alvo: HTMLElement) =>
    texto(secaoEl(alvo, 'titulo-exportar').querySelector('.status'));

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

  beforeEach(congelarData);

  it('baixa um .txt: cabeçalho com universo e cobertura verificada e uma linha por jogo', async () => {
    const { blobs, nomes } = espiarDownload();
    const real = gerarFechamento({ universo: faixa(1, 17), cobertura: 13 });
    const alvo = montar(servidor);
    await mostrarResultado(alvo, real);
    botao(alvo, x.botao)!.click();
    await vi.waitFor(() => expect(blobs).toHaveLength(1));
    expect(nomes[0]).toBe(nomeDoArquivoFechamento(DATA));
    expect(nomes[0]).toBe('fechamento-lotofacil-2026-11-25.txt');
    expect(blobs[0]!.type).toContain('text/plain');
    const conteudo = await blobs[0]!.text();
    expect(conteudo).toBe(textoDoFechamento(real, DATA));
    const linhas = conteudo.split('\n').filter(Boolean);
    expect(linhas[0]).toBe('# Fechamento de jogos - Lotofácil');
    expect(conteudo).toContain(
      '# Universo (17 dezenas): 01 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17',
    );
    expect(conteudo).toContain(`# ${t.resultado.verificada(real.verificacao.cobertura!)}`);
    const jogos = linhas.filter((l) => !l.startsWith('#'));
    expect(jogos).toHaveLength(real.jogos.length);
    expect(jogos.every((l) => /^(\d\d ){14}\d\d$/.test(l))).toBe(true);
    await vi.waitFor(() =>
      expect(statusExportar(alvo)).toBe(x.baixado(nomes[0]!, real.jogos.length)),
    );
  });

  it('o arquivo inclui TODOS os jogos, não só os 100 que a lista mostra', async () => {
    const { blobs } = espiarDownload();
    const alvo = montar(servidor);
    await mostrarResultado(alvo, resultadoCom(combinacoes(21, 15, 250)));
    expect(alvo.querySelectorAll('.jogos li')).toHaveLength(100);
    botao(alvo, x.botao)!.click();
    await vi.waitFor(() => expect(blobs).toHaveLength(1));
    const jogos = (await blobs[0]!.text()).split('\n').filter((l) => l && !l.startsWith('#'));
    expect(jogos).toHaveLength(250);
  });

  it('se o navegador não consegue baixar, avisa', async () => {
    URL.createObjectURL = vi.fn(() => {
      throw new Error('sem suporte');
    });
    const alvo = montar(servidor);
    await mostrarResultado(alvo, resultadoCom(combinacoes(21, 15, 2)));
    botao(alvo, x.botao)!.click();
    await vi.waitFor(() => expect(statusExportar(alvo)).toContain(x.falhou));
  });
});

describe('Fechamento: conferir contra o histórico (9.5c)', () => {
  const c = textos.fechamento.saida.conferir;

  /** Melhor resultado de um jogo, à parte do código do app: interseção de conjuntos no JSON cru. */
  function melhorCru(jogo: readonly number[]): { acertos: number; concurso: number } {
    const meu = new Set(jogo);
    let melhor = { acertos: -1, concurso: 0 };
    for (const [concurso, , dezenas] of historicoCru.concursos) {
      const acertos = dezenas.filter((d) => meu.has(d)).length;
      if (acertos > melhor.acertos || (acertos === melhor.acertos && concurso > melhor.concurso)) {
        melhor = { acertos, concurso };
      }
    }
    return melhor;
  }

  it('só baixa o histórico ao pedir; mostra resumo do conjunto e o melhor de cada jogo', async () => {
    const real = gerarFechamento({ universo: faixa(1, 17), cobertura: 13 });
    const alvo = montar(servidor);
    await mostrarResultado(alvo, real);
    await vi.waitFor(() =>
      expect(servidor.pedidosDeDados()).toContain('lotofacil/tabela_geral.json'),
    );
    expect(servidor.pedidosDeDados()).not.toContain('lotofacil/historico.json');

    botao(alvo, c.botao)!.click();
    await vi.waitFor(() => expect(alvo.querySelector('.resumo')).not.toBeNull());
    expect(servidor.pedidosDeDados()).toContain('lotofacil/historico.json');

    const esperado = real.jogos.map(melhorCru);
    const melhor = Math.max(...esperado.map((m) => m.acertos));
    const noMelhor = esperado.filter((m) => m.acertos === melhor).length;
    const resumo = texto(alvo.querySelector('.resumo'));
    expect(resumo).toContain(c.tituloResultado(historicoCru.concursos.length));
    expect(resumo).toContain(c.melhor(melhor, noMelhor));
    for (const acertos of new Set(esperado.map((m) => m.acertos))) {
      expect(resumo).toContain(
        c.faixa(acertos, esperado.filter((m) => m.acertos === acertos).length),
      );
    }
    expect(resumo).toContain(c.nota);
    // Cada jogo da lista traz o melhor resultado dele (a mesma conferência da tela Conferir jogo).
    const itens = Array.from(alvo.querySelectorAll('.jogos li'));
    expect(itens).toHaveLength(real.jogos.length);
    itens.forEach((li, i) => {
      expect(texto(li.querySelector('.melhor'))).toBe(
        textos.jogos.melhor(esperado[i]!.acertos, esperado[i]!.concurso),
      );
    });
    expect(texto(alvo)).not.toMatch(/garant/i);
  });

  it('funciona sem rede quando o histórico já está guardado', async () => {
    const arm = new ArmazenamentoEmMemoria();
    await criarFonte(servidor, arm).garantir({
      arquivos: ['historico', 'tabela_geral'],
      loterias: ['lotofacil'],
    });
    servidor.com500.add('index.json');
    servidor.com500.add('lotofacil/historico.json');
    const alvo = montar(servidor, { fonte: criarFonte(servidor, arm) });
    await mostrarResultado(alvo, gerarFechamento({ universo: faixa(1, 16), cobertura: 14 }));
    botao(alvo, c.botao)!.click();
    await vi.waitFor(() => expect(alvo.querySelector('.resumo')).not.toBeNull());
  });

  it('sem histórico (fora do ar e sem nada guardado): erro explicado, sem resumo', async () => {
    servidor.com500.add('lotofacil/historico.json');
    const alvo = montar(servidor);
    await mostrarResultado(alvo, resultadoCom(combinacoes(21, 15, 2)));
    botao(alvo, c.botao)!.click();
    await vi.waitFor(() => expect(alertas(alvo).length).toBeGreaterThan(0));
    expect(alvo.querySelector('.resumo')).toBeNull();
    expect(botao(alvo, c.botao)!.disabled).toBe(false); // dá para tentar de novo
  });

  it('conjunto grande (130 jogos, várias fatias): mesmo resumo do cálculo independente', async () => {
    const jogos = combinacoes(21, 15, 130);
    const alvo = montar(servidor);
    await mostrarResultado(alvo, resultadoCom(jogos));
    botao(alvo, c.botao)!.click();
    await vi.waitFor(() => expect(alvo.querySelector('.resumo')).not.toBeNull());
    const esperado = jogos.map(melhorCru);
    const melhor = Math.max(...esperado.map((m) => m.acertos));
    expect(texto(alvo.querySelector('.resumo'))).toContain(
      c.melhor(melhor, esperado.filter((m) => m.acertos === melhor).length),
    );
    expect(alvo.querySelector('progress')).toBeNull();
    expect(texto(alvo.querySelectorAll('.jogos li')[0]!)).toContain(
      'Melhor resultado no histórico',
    );
  });

  it('editar uma escolha apaga o resumo e a marca de cada jogo', async () => {
    const alvo = montar(servidor);
    await mostrarResultado(alvo, gerarFechamento({ universo: faixa(1, 16), cobertura: 14 }));
    botao(alvo, c.botao)!.click();
    await vi.waitFor(() => expect(alvo.querySelector('.resumo')).not.toBeNull());
    bola(universoEl(alvo), 16).click();
    flushSync();
    expect(alvo.querySelector('.resumo')).toBeNull();
    expect(alvo.querySelector('.jogos')).toBeNull();
  });

  it('sair da tela durante a conferência não deixa nada pendente nem lança erro', async () => {
    const alvo = montar(servidor);
    await mostrarResultado(alvo, resultadoCom(combinacoes(21, 15, 400)));
    botao(alvo, c.botao)!.click();
    flushSync();
    desmontar();
    await new Promise((ok) => setTimeout(ok, 50));
    expect(document.body.querySelector('.resumo')).toBeNull();
  });
});
