// Salvar um lote de jogos em Meus jogos (9.5a): teto de 1.000 avisado ANTES de gravar, nada
// gravado pela metade, jogos repetidos pulados, ordem e nomes identificáveis.
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import type { Slug } from '../dados/tipos';
import { criarJogo, type JogoSalvo } from './jogo';
import { RepositorioEmMemoria, type RepositorioJogos } from './repositorio';
import { RepositorioIndexedDB } from './repositorio-idb';
import {
  MAXIMO_JOGOS_SALVOS,
  planejarLote,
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

/** Quina distintas já guardadas (jogos de outra loteria também contam para o teto). */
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

describe('planejarLote', () => {
  it('o teto é o mesmo do arquivo de backup: 1.000', () => {
    expect(MAXIMO_JOGOS_SALVOS).toBe(1000);
  });

  it('repositório vazio: tudo cabe e nada é gravado só por planejar', async () => {
    const repo = new RepositorioEmMemoria();
    const plano = await planejarLote(repo, LOTERIA, lote(20));
    expect(plano).toMatchObject({
      guardados: 0,
      cabem: 1000,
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

  it('o teto conta jogos de todas as loterias', async () => {
    const repo = await repoComQuina(990);
    const plano = await planejarLote(repo, LOTERIA, lote(30));
    expect(plano.guardados).toBe(990);
    expect(plano.cabem).toBe(10);
    expect(plano.gravaveis).toBe(10);
    expect(plano.sobram).toBe(20);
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

  it('cabe no limite exato: 990 guardados + 10 novos = 1.000', async () => {
    const repo = await repoComQuina(990);
    const r = await salvarLote(repo, LOTERIA, lote(10), { agora: AGORA, novoId });
    expect(r).toMatchObject({ tipo: 'salvo', gravados: 10, sobraram: 0 });
    expect(await repo.listar()).toHaveLength(1000);
  });

  it('1.000 jogos de uma vez num repositório vazio cabem (é o teto, não passa dele)', async () => {
    const repo = new RepositorioEmMemoria();
    const r = await salvarLote(repo, LOTERIA, lote(1000), { agora: AGORA, novoId });
    expect(r).toMatchObject({ tipo: 'salvo', gravados: 1000 });
    expect(await repo.listar()).toHaveLength(1000);
  });

  it('não cabe: devolve `excede` com o plano e NÃO grava nada (nem parte)', async () => {
    const repo = await repoComQuina(995);
    const antes = await repo.listarIds();
    const r = await salvarLote(repo, LOTERIA, lote(10), { agora: AGORA, novoId });
    expect(r.tipo).toBe('excede');
    const plano = (r as Extract<ResultadoLote, { tipo: 'excede' }>).plano;
    expect(plano).toMatchObject({ guardados: 995, cabem: 5, gravaveis: 5, sobram: 5 });
    expect(await repo.listarIds()).toEqual(antes);
  });

  it('1.001 jogos num repositório vazio: excede, nada gravado', async () => {
    const repo = new RepositorioEmMemoria();
    const r = await salvarLote(repo, LOTERIA, lote(1001), { agora: AGORA, novoId });
    expect(r.tipo).toBe('excede');
    expect(await repo.listar()).toHaveLength(0);
  });

  it('com `aceitarParcial`, grava só os primeiros que cabem e diz quantos ficaram de fora', async () => {
    const repo = await repoComQuina(995);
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
    const fechamento = (await repo.listar(LOTERIA)).map((j) => j.nome);
    expect(fechamento).toEqual(
      Array.from({ length: 5 }, (_, i) => `Fechamento 2026-11-25 #${i + 1}`),
    );
    expect(await repo.listar()).toHaveLength(1000);
  });

  it('repositório cheio: parcial não grava nada e ainda assim não mente', async () => {
    const repo = await repoComQuina(1000);
    const r = await salvarLote(repo, LOTERIA, lote(3), {
      agora: AGORA,
      novoId,
      aceitarParcial: true,
    });
    expect(r).toMatchObject({ tipo: 'salvo', gravados: 0, sobraram: 3, primeiro: false });
    expect(await repo.listar()).toHaveLength(1000);
  });

  it('no IndexedDB: 1.000 jogos gravam e sobrevivem a reabrir o banco; o 1.001º não entra', async () => {
    const fabrica = new IDBFactory();
    const repo = new RepositorioIndexedDB(fabrica);
    const r = await salvarLote(repo, LOTERIA, lote(1000), { agora: AGORA, novoId });
    expect(r).toMatchObject({ tipo: 'salvo', gravados: 1000 });
    await repo.fechar();
    const reaberto = new RepositorioIndexedDB(fabrica);
    expect(await reaberto.listar()).toHaveLength(1000);
    const mais = await salvarLote(reaberto, LOTERIA, lote(1, 1000), { agora: AGORA, novoId });
    expect(mais.tipo).toBe('excede');
    expect(await reaberto.listar()).toHaveLength(1000);
    await reaberto.fechar();
  }, 30000);

  it('falha da gravação não deixa nada: a gravação é uma só', async () => {
    const base = new RepositorioEmMemoria();
    let chamadas = 0;
    const repo: RepositorioJogos = {
      listar: (l) => base.listar(l),
      listarIds: () => base.listarIds(),
      renomear: (i, n) => base.renomear(i, n),
      apagar: (i) => base.apagar(i),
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
