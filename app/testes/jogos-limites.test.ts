// @vitest-environment node
// Tetos de jogos POR LOTERIA no backup e na persistência (decisão do usuário, 2026-12-01):
// Lotofácil 10.000, demais 1.000. Exportar nunca gera arquivo que Importar recusa; importar respeita
// o teto de cada loteria sem apagar nada e conta o que ficou de fora. IndexedDB falso, sem rede.
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import {
  MAXIMO_ITENS_ARQUIVO,
  TAMANHO_MAXIMO_ARQUIVO,
  serializarJogos,
} from '../src/jogos/arquivo';
import { MAXIMO_JOGOS_POR_LOTERIA } from '../src/jogos/limites';
import { RepositorioIndexedDB } from '../src/jogos/repositorio-idb';
import { exportarJogos, importarJogos, planejarLote, salvarLote } from '../src/jogos/servico';
import { RepositorioEmMemoria } from '../src/jogos/repositorio';
import { textos } from '../src/lib/textos';
import { jogosDe } from './apoio-jogos-volume';

const T0 = new Date('2026-12-01T15:00:00Z');
let contador = 0;
const novoId = (): string => `novo${++contador}`;

async function repoCom(jogos: Parameters<RepositorioIndexedDB['gravar']>[0]) {
  const repo = new RepositorioIndexedDB(new IDBFactory());
  await repo.gravar(jogos);
  return repo;
}

describe('backup cheio: 13.000 jogos', () => {
  it('exporta tudo, o arquivo é aceito pela importação e volta idêntico em outro aparelho', async () => {
    const todos = [
      ...jogosDe('lotofacil', 10000, { nome: (i) => `Fechamento 2026-12-01 #${i + 1}` }),
      ...jogosDe('megasena', 1000),
      ...jogosDe('quina', 1000),
      ...jogosDe('lotomania', 1000),
    ];
    const origem = await repoCom(todos);
    const arquivo = await exportarJogos(origem, T0);
    expect(arquivo.quantidade).toBe(MAXIMO_ITENS_ARQUIVO);
    expect(arquivo.conteudo.length).toBeLessThanOrEqual(TAMANHO_MAXIMO_ARQUIVO);

    const destino = new RepositorioIndexedDB(new IDBFactory());
    const r = await importarJogos(destino, arquivo.conteudo, novoId);
    expect(r).toEqual({
      tipo: 'importado',
      entraram: 13000,
      ignorados: 0,
      invalidos: 0,
      foraDoTeto: 0,
      foraDoTetoPorLoteria: {},
    });
    expect(await destino.listar()).toEqual(await origem.listar());
    // Importar de novo não duplica e não estoura o teto.
    expect(await importarJogos(destino, arquivo.conteudo, novoId)).toMatchObject({
      entraram: 0,
      ignorados: 13000,
      foraDoTeto: 0,
    });
    await origem.fechar();
    await destino.fechar();
  }, 120000);
});

describe('importar respeita o teto de cada loteria', () => {
  it('Quina quase cheia: entram só as que cabem, o resto é contado, nada existente é apagado', async () => {
    const proprios = jogosDe('quina', 998, { prefixo: 'meu' });
    const destino = await repoCom(proprios);
    const doArquivo = [
      ...jogosDe('quina', 1005, { prefixo: 'arq', deslocamento: 5000 }),
      ...jogosDe('megasena', 3, { prefixo: 'mg' }),
    ];
    const texto = serializarJogos(doArquivo, T0);

    const r = await importarJogos(destino, texto, novoId);
    expect(r).toEqual({
      tipo: 'importado',
      entraram: 2 + 3,
      ignorados: 0,
      invalidos: 0,
      foraDoTeto: 1003,
      foraDoTetoPorLoteria: { quina: 1003 },
    });
    const quina = await destino.listar('quina');
    expect(quina).toHaveLength(MAXIMO_JOGOS_POR_LOTERIA.quina);
    // Tudo o que existia continua lá, igual.
    const ids = new Set(quina.map((j) => j.id));
    for (const j of proprios) expect(ids.has(j.id)).toBe(true);
    // Os que entraram são os primeiros do arquivo.
    expect(ids.has('arq5000') && ids.has('arq5001')).toBe(true);
    expect(ids.has('arq5002')).toBe(false);
    expect(await destino.listar('megasena')).toHaveLength(3);
    await destino.fechar();
  });

  it('Lotofácil: um arquivo de 10.000 sobre 5.000 diferentes já guardados enche em 10.000 e deixa 5.000 de fora', async () => {
    const destino = await repoCom(
      jogosDe('lotofacil', 5000, { prefixo: 'meu', deslocamento: 20000 }),
    );
    const texto = serializarJogos(jogosDe('lotofacil', 10000, { prefixo: 'arq' }), T0);
    const r = await importarJogos(destino, texto, novoId);
    expect(r).toMatchObject({
      tipo: 'importado',
      entraram: 5000,
      foraDoTeto: 5000,
      foraDoTetoPorLoteria: { lotofacil: 5000 },
    });
    expect(await destino.listar('lotofacil')).toHaveLength(10000);
    await destino.fechar();
  }, 60000);

  it('o texto da tela diz quantos ficaram de fora e que o resto foi mantido', () => {
    const t = textos.jogos;
    const resumo = t.resultadoImportacao(5, 0, 0, 1003);
    expect(resumo).toContain('5 jogos importados');
    expect(resumo).toContain('1.003 não couberam no limite de jogos da loteria');
    expect(t.resultadoImportacao(5, 0, 0)).not.toContain('limite');
    const detalhe = t.foraDoTetoDetalhe([{ loteria: 'Quina', quantidade: 1003, maximo: 1000 }]);
    expect(detalhe).toContain('Quina, 1.003 de fora (máximo de 1.000 jogos)');
    expect(detalhe).toContain('já estavam salvos foram mantidos');
    expect(`${resumo} ${detalhe}`).not.toMatch(/garant/i);
  });
});

describe('laços longos cedem a vez à tela (interação nunca fica presa por milhares de jogos)', () => {
  /** Quantos "quadros" (tarefas do laço de eventos) passaram durante `operacao`. */
  async function quadrosDurante(operacao: () => Promise<unknown>): Promise<number> {
    let quadros = 0;
    const id = setInterval(() => quadros++, 0);
    try {
      await operacao();
    } finally {
      clearInterval(id);
    }
    return quadros;
  }

  it('salvar 10.000 jogos em lote', async () => {
    const lote = jogosDe('lotofacil', 10000).map((j) => ({ dezenas: j.dezenas, nome: null }));
    const repo = new RepositorioEmMemoria();
    const quadros = await quadrosDurante(() => salvarLote(repo, 'lotofacil', lote));
    expect(quadros).toBeGreaterThan(0);
    expect(await repo.listar('lotofacil')).toHaveLength(10000);
  }, 30000);

  it('planejar 10.000 jogos já salvos', async () => {
    const jogos = jogosDe('lotofacil', 10000);
    const repo = await repoCom(jogos);
    const lote = jogos.map((j) => ({ dezenas: j.dezenas, nome: null }));
    let plano: Awaited<ReturnType<typeof planejarLote>> | null = null;
    const quadros = await quadrosDurante(async () => {
      plano = await planejarLote(repo, 'lotofacil', lote);
    });
    expect(quadros).toBeGreaterThan(0);
    expect(plano).toMatchObject({ jaSalvos: 10000, novos: [] });
    await repo.fechar();
  }, 30000);

  it('importar um backup de 13.000 jogos', async () => {
    const todos = [
      ...jogosDe('lotofacil', 10000),
      ...jogosDe('megasena', 1000),
      ...jogosDe('quina', 1000),
      ...jogosDe('lotomania', 1000),
    ];
    const texto = serializarJogos(todos, T0);
    const destino = new RepositorioEmMemoria();
    const quadros = await quadrosDurante(() => importarJogos(destino, texto, novoId));
    expect(quadros).toBeGreaterThan(0);
    expect(await destino.listar()).toHaveLength(13000);
  }, 60000);
});
