// Salvar um lote de jogos em Meus jogos (9.5a): teto POR LOTERIA (Lotofácil 10.000, demais 1.000)
// avisado ANTES de gravar, nada gravado pela metade, jogos repetidos pulados, ordem e nomes identificáveis.
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import type { Slug } from '../dados/tipos';
import { criarJogo, type JogoSalvo } from './jogo';
import { RepositorioEmMemoria, type RepositorioJogos } from './repositorio';
import { RepositorioIndexedDB } from './repositorio-idb';
import { MAXIMO_JOGOS_POR_LOTERIA, MAXIMO_JOGOS_TOTAL } from './limites';
import {
  planejarLote,
  salvarJogo,
  salvarLote,
  type EntradaLote,
  type ResultadoLote,
} from './servico';

const AGORA = new Date('2026-11-25T15:00:00Z');

/** As primeiras `quantidade` combinações de `k` dezenas de 1..n, em ordem lexicográfica. */
function combinacoes(n: number, k: number, quantidade: number): number[][] {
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

let contadorId = 0;
const novoId = (): string => `id${++contadorId}`;

/** Quina distintas já guardadas (o teto é por loteria: não contam para a Lotofácil). */
async function repoComQuina(quantidade: number): Promise<RepositorioEmMemoria> {
  const repo = new RepositorioEmMemoria();
  const jogos: JogoSalvo[] = combinacoes(80, 5, quantidade).map((dezenas, i) => {
    const c = criarJogo({ loteria: 'quina', dezenas, nome: `Quina ${i}` }, `q${i}`, AGORA);
    if (!c.ok) throw new Error('jogo de teste inválido');
    return c.valor;
  });
  await repo.gravar(jogos);
  return repo;
}

const lote = (quantidade: number, de = 0): EntradaLote[] =>
  combinacoes(21, 15, de + quantidade)
    .slice(de)
    .map((dezenas, i) => ({ dezenas, nome: `Fechamento 2026-11-25 #${de + i + 1}` }));

const LOTERIA: Slug = 'lotofacil';

/** Lotofácil distintas já guardadas, todas com a dezena 25 (o `lote` só usa 1..21). */
async function repoComLotofacil(quantidade: number): Promise<RepositorioEmMemoria> {
  const repo = new RepositorioEmMemoria();
  const jogos: JogoSalvo[] = combinacoes(24, 14, quantidade).map((dezenas, i) => {
    const c = criarJogo({ loteria: LOTERIA, dezenas: [...dezenas, 25] }, `l${i}`, AGORA);
    if (!c.ok) throw new Error('jogo de teste inválido');
    return c.valor;
  });
  await repo.gravar(jogos);
  return repo;
}

describe('tetos por loteria', () => {
  it('Lotofácil 10.000; Mega-Sena, Quina e Lotomania 1.000; o arquivo aceita a soma (13.000)', () => {
    expect(MAXIMO_JOGOS_POR_LOTERIA).toEqual({
      lotofacil: 10000,
      megasena: 1000,
      quina: 1000,
      lotomania: 1000,
    });
    expect(MAXIMO_JOGOS_TOTAL).toBe(13000);
  });
});

describe('planejarLote', () => {
  it('repositório vazio: tudo cabe e nada é gravado só por planejar', async () => {
    const repo = new RepositorioEmMemoria();
    const plano = await planejarLote(repo, LOTERIA, lote(20));
    expect(plano).toMatchObject({
      guardados: 0,
      maximo: 10000,
      cabem: 10000,
      jaSalvos: 0,
      invalidos: 0,
      gravaveis: 20,
      sobram: 0,
    });
    expect(plano.novos).toHaveLength(20);
    expect(await repo.listar()).toHaveLength(0);
  });

  it('pula jogos já salvos (mesma loteria e dezenas, nome não conta) e repetidos no lote', async () => {
    const repo = new RepositorioEmMemoria();
    const base = lote(5);
    const existente = criarJogo(
      { loteria: LOTERIA, dezenas: base[1]!.dezenas, nome: 'Outro nome' },
      'x1',
      AGORA,
    );
    if (!existente.ok) throw new Error('inválido');
    await repo.gravar([existente.valor]);
    const plano = await planejarLote(repo, LOTERIA, [...base, base[3]!]);
    expect(plano.jaSalvos).toBe(2); // o salvo antes e a repetição dentro do lote
    expect(plano.novos).toHaveLength(4);
    expect(plano.guardados).toBe(1);
  });

  it('conta como inválidos os itens que não são jogo da loteria', async () => {
    const plano = await planejarLote(new RepositorioEmMemoria(), LOTERIA, [
      { dezenas: [1, 2, 3], nome: null },
      { dezenas: lote(1)[0]!.dezenas, nome: 'x'.repeat(41) },
      lote(1)[0]!,
    ]);
    expect(plano.invalidos).toBe(2);
    expect(plano.novos).toHaveLength(1);
  });

  it('o teto é por loteria: 1.000 jogos da Quina não tiram espaço da Lotofácil', async () => {
    const repo = await repoComQuina(1000);
    const plano = await planejarLote(repo, LOTERIA, lote(30));
    expect(plano).toMatchObject({ guardados: 0, maximo: 10000, cabem: 10000, sobram: 0 });
    expect(plano.guardadosEmTodas).toBe(1000);
  });

  it('só os jogos da MESMA loteria contam: 9.990 da Lotofácil deixam cabendo 10', async () => {
    const repo = await repoComLotofacil(9990);
    await repo.gravar(await (await repoComQuina(1000)).listar());
    const plano = await planejarLote(repo, LOTERIA, lote(30));
    expect(plano).toMatchObject({ guardados: 9990, cabem: 10, gravaveis: 10, sobram: 20 });
    expect(plano.guardadosEmTodas).toBe(10990);
  });
});

describe('salvarLote', () => {
  it('grava o lote numa vez, com nome identificável, e o #1 aparece primeiro na lista', async () => {
    const repo = new RepositorioEmMemoria();
    const r = await salvarLote(repo, LOTERIA, lote(25), {
      agora: AGORA,
      novoId,
      conferidoAte: 3803,
    });
    expect(r).toMatchObject({
      tipo: 'salvo',
      gravados: 25,
      jaSalvos: 0,
      sobraram: 0,
      primeiro: true,
      primeiroNome: 'Fechamento 2026-11-25 #1',
      ultimoNome: 'Fechamento 2026-11-25 #25',
    });
    const salvos = await repo.listar(LOTERIA);
    expect(salvos).toHaveLength(25);
    // Mais recentes primeiro: a lista de Meus jogos sai na ordem #1, #2, #3...
    expect(salvos.map((j) => j.nome)).toEqual(
      Array.from({ length: 25 }, (_, i) => `Fechamento 2026-11-25 #${i + 1}`),
    );
    expect(salvos.every((j) => j.conferidoAte === 3803)).toBe(true);
    expect(salvos.every((j) => j.dezenas.length === 15)).toBe(true);
    // Mesmo conjunto de dezenas que o lote.
    expect(new Set(salvos.map((j) => j.dezenas.join(',')))).toEqual(
      new Set(lote(25).map((e) => e.dezenas.join(','))),
    );
  });

  it('chamar de novo não duplica: tudo já salvo, nada a gravar', async () => {
    const repo = new RepositorioEmMemoria();
    await salvarLote(repo, LOTERIA, lote(10), { agora: AGORA, novoId });
    const r = await salvarLote(repo, LOTERIA, lote(10), { agora: AGORA, novoId });
    expect(r).toMatchObject({ tipo: 'salvo', gravados: 0, jaSalvos: 10, primeiro: false });
    expect(await repo.listar()).toHaveLength(10);
  });

  it('`primeiro` só vale se NENHUM jogo existe, de qualquer loteria', async () => {
    const repo = await repoComQuina(1);
    const r = await salvarLote(repo, LOTERIA, lote(2), { agora: AGORA, novoId });
    expect(r).toMatchObject({ tipo: 'salvo', gravados: 2, primeiro: false });
  });

  it('limite da Lotofácil: 9.999 guardados + 1 novo = 10.000 cabe', async () => {
    const repo = await repoComLotofacil(9999);
    const r = await salvarLote(repo, LOTERIA, lote(1), { agora: AGORA, novoId });
    expect(r).toMatchObject({ tipo: 'salvo', gravados: 1, sobraram: 0 });
    expect(await repo.listar(LOTERIA)).toHaveLength(10000);
  });

  it('10.000 jogos de uma vez num repositório vazio cabem (é o teto, não passa dele)', async () => {
    const repo = new RepositorioEmMemoria();
    const r = await salvarLote(repo, LOTERIA, lote(10000), { agora: AGORA, novoId });
    expect(r).toMatchObject({ tipo: 'salvo', gravados: 10000 });
    expect(await repo.listar()).toHaveLength(10000);
  }, 30000);

  it('10.001º jogo da Lotofácil: `excede`, nada gravado', async () => {
    const repo = await repoComLotofacil(10000);
    const antes = await repo.listarIds();
    const r = await salvarLote(repo, LOTERIA, lote(1), { agora: AGORA, novoId });
    expect(r.tipo).toBe('excede');
    expect((r as Extract<ResultadoLote, { tipo: 'excede' }>).plano).toMatchObject({
      guardados: 10000,
      cabem: 0,
      gravaveis: 0,
      sobram: 1,
    });
    expect(await repo.listarIds()).toEqual(antes);
  }, 30000);

  it('não cabe: devolve `excede` com o plano e NÃO grava nada (nem parte)', async () => {
    const repo = await repoComLotofacil(9995);
    const antes = await repo.listarIds();
    const r = await salvarLote(repo, LOTERIA, lote(10), { agora: AGORA, novoId });
    expect(r.tipo).toBe('excede');
    const plano = (r as Extract<ResultadoLote, { tipo: 'excede' }>).plano;
    expect(plano).toMatchObject({ guardados: 9995, cabem: 5, gravaveis: 5, sobram: 5 });
    expect(await repo.listarIds()).toEqual(antes);
  }, 30000);

  it('10.001 jogos num repositório vazio: excede, nada gravado', async () => {
    const repo = new RepositorioEmMemoria();
    const r = await salvarLote(repo, LOTERIA, lote(10001), { agora: AGORA, novoId });
    expect(r.tipo).toBe('excede');
    expect(await repo.listar()).toHaveLength(0);
  }, 30000);

  it('com `aceitarParcial`, grava só os primeiros que cabem e diz quantos ficaram de fora', async () => {
    const repo = await repoComLotofacil(9995);
    const r = await salvarLote(repo, LOTERIA, lote(10), {
      agora: AGORA,
      novoId,
      aceitarParcial: true,
    });
    expect(r).toMatchObject({
      tipo: 'salvo',
      gravados: 5,
      sobraram: 5,
      primeiroNome: 'Fechamento 2026-11-25 #1',
      ultimoNome: 'Fechamento 2026-11-25 #5',
    });
    const fechamento = (await repo.listar(LOTERIA))
      .map((j) => j.nome)
      .filter((n) => n?.startsWith('Fechamento'));
    expect(fechamento).toEqual(
      Array.from({ length: 5 }, (_, i) => `Fechamento 2026-11-25 #${i + 1}`),
    );
    expect(await repo.listar()).toHaveLength(10000);
  }, 30000);

  it('Lotofácil cheia: parcial não grava nada e ainda assim não mente', async () => {
    const repo = await repoComLotofacil(10000);
    const r = await salvarLote(repo, LOTERIA, lote(3), {
      agora: AGORA,
      novoId,
      aceitarParcial: true,
    });
    expect(r).toMatchObject({ tipo: 'salvo', gravados: 0, sobraram: 3, primeiro: false });
    expect(await repo.listar()).toHaveLength(10000);
  }, 30000);

  it('Quina continua em 1.000: lote de Quina que não cabe excede, mesmo com a Lotofácil vazia', async () => {
    const repo = await repoComQuina(995);
    const novos = combinacoes(80, 5, 1005)
      .slice(995)
      .map((dezenas) => ({ dezenas, nome: null }));
    const r = await salvarLote(repo, 'quina', novos, { agora: AGORA, novoId });
    expect(r.tipo).toBe('excede');
    expect((r as Extract<ResultadoLote, { tipo: 'excede' }>).plano).toMatchObject({
      guardados: 995,
      maximo: 1000,
      cabem: 5,
      sobram: 5,
    });
    expect(await repo.listar('quina')).toHaveLength(995);
  });

  it('no IndexedDB: 10.000 jogos gravam numa transação e sobrevivem a reabrir o banco; o 10.001º não entra', async () => {
    const fabrica = new IDBFactory();
    const repo = new RepositorioIndexedDB(fabrica);
    const r = await salvarLote(repo, LOTERIA, lote(10000), { agora: AGORA, novoId });
    expect(r).toMatchObject({ tipo: 'salvo', gravados: 10000 });
    await repo.fechar();
    const reaberto = new RepositorioIndexedDB(fabrica);
    expect(await reaberto.listar()).toHaveLength(10000);
    expect(await reaberto.listar(LOTERIA)).toHaveLength(10000);
    const mais = await salvarLote(reaberto, LOTERIA, lote(1, 10000), { agora: AGORA, novoId });
    expect(mais.tipo).toBe('excede');
    expect(await reaberto.listar()).toHaveLength(10000);
    await reaberto.fechar();
  }, 60000);

  it('no IndexedDB: a Quina para em 1.000 e não é afetada pelos jogos da Lotofácil', async () => {
    const repo = new RepositorioIndexedDB(new IDBFactory());
    await salvarLote(repo, LOTERIA, lote(2000), { agora: AGORA, novoId });
    const quina = combinacoes(80, 5, 1001).map((dezenas) => ({ dezenas, nome: null }));
    const cheio = await salvarLote(repo, 'quina', quina, { agora: AGORA, novoId });
    expect(cheio.tipo).toBe('excede');
    const ok = await salvarLote(repo, 'quina', quina.slice(0, 1000), { agora: AGORA, novoId });
    expect(ok).toMatchObject({ tipo: 'salvo', gravados: 1000 });
    expect(await repo.listar('quina')).toHaveLength(1000);
    expect(await repo.listar(LOTERIA)).toHaveLength(2000);
    await repo.fechar();
  }, 60000);

  it('falha da gravação não deixa nada: a gravação é uma só', async () => {
    const base = new RepositorioEmMemoria();
    let chamadas = 0;
    const repo: RepositorioJogos = {
      listar: (l) => base.listar(l),
      listarIds: () => base.listarIds(),
      renomear: (i, n) => base.renomear(i, n),
      apagar: (i) => base.apagar(i),
      apagarDaLoteria: (l) => base.apagarDaLoteria(l),
      avancarMarcas: (m, s) => base.avancarMarcas(m, s),
      gravar: async () => {
        chamadas++;
        throw new Error('disco cheio');
      },
    };
    await expect(salvarLote(repo, LOTERIA, lote(40), { agora: AGORA, novoId })).rejects.toThrow(
      'disco cheio',
    );
    expect(chamadas).toBe(1); // um único `gravar` com o lote inteiro (o repositório real é tudo ou nada)
    expect(await base.listar()).toHaveLength(0);
  });
});

describe('salvarJogo (um jogo): teto da loteria', () => {
  const entrada = (dezenas: readonly number[]) => ({ loteria: LOTERIA, dezenas, nome: null });

  it('Lotofácil: o 10.000º entra e o 10.001º volta `cheio`, sem gravar', async () => {
    const repo = await repoComLotofacil(9999);
    const ok = await salvarJogo(repo, entrada(lote(1)[0]!.dezenas), AGORA, novoId);
    expect(ok).toMatchObject({ tipo: 'salvo', primeiro: false });
    expect(await repo.listar(LOTERIA)).toHaveLength(10000);
    const cheio = await salvarJogo(repo, entrada(lote(2)[1]!.dezenas), AGORA, novoId);
    expect(cheio).toEqual({ tipo: 'cheio', maximo: 10000 });
    expect(await repo.listar(LOTERIA)).toHaveLength(10000);
  }, 30000);

  it('duplicado continua valendo mesmo com a loteria cheia', async () => {
    const repo = await repoComLotofacil(10000);
    const existente = (await repo.listar(LOTERIA))[0]!;
    const r = await salvarJogo(repo, entrada([...existente.dezenas]), AGORA, novoId);
    expect(r.tipo).toBe('duplicado');
  }, 30000);

  it('Quina: 1.000 e para; 1.000 jogos da Lotofácil não mudam isso, nem o contrário', async () => {
    const repo = await repoComQuina(1000);
    await repo.gravar(await (await repoComLotofacil(1000)).listar());
    const q = await salvarJogo(repo, { loteria: 'quina', dezenas: [76, 77, 78, 79, 80] }, AGORA);
    expect(q).toEqual({ tipo: 'cheio', maximo: 1000 });
    const l = await salvarJogo(repo, entrada(lote(1)[0]!.dezenas), AGORA, novoId);
    expect(l.tipo).toBe('salvo');
  });
});
