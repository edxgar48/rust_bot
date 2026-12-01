// @vitest-environment node
// "Apagar todos os jogos desta loteria" (pedido de 2026-12-01): serviço e repositórios. Só a loteria
// escolhida é apagada, as outras ficam intactas, 0 jogos não é erro, 10.000 jogos não travam a tela
// e uma falha deixa tudo como estava. IndexedDB falso, sem rede.
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { RepositorioEmMemoria, type RepositorioJogos } from '../src/jogos/repositorio';
import { RepositorioIndexedDB, RepositorioResiliente } from '../src/jogos/repositorio-idb';
import { apagarJogosDaLoteria } from '../src/jogos/servico';
import { jogosDe } from './apoio-jogos-volume';

const fabricas: [string, () => RepositorioJogos][] = [
  ['em memória', () => new RepositorioEmMemoria()],
  ['IndexedDB', () => new RepositorioIndexedDB(new IDBFactory())],
  ['resiliente', () => new RepositorioResiliente(new IDBFactory())],
];

describe.each(fabricas)('apagarJogosDaLoteria (%s)', (_nome, criar) => {
  it('apaga só os jogos da loteria escolhida e devolve a contagem; as outras ficam intactas', async () => {
    const repo = criar();
    const quina = jogosDe('quina', 7);
    const mega = jogosDe('megasena', 4, { conferidoAte: 2900 });
    const loto = jogosDe('lotofacil', 3, { nome: (i) => `Jogo ${i}` });
    await repo.gravar([...quina, ...mega, ...loto]);
    const antesMega = await repo.listar('megasena');
    const antesLoto = await repo.listar('lotofacil');

    expect(await apagarJogosDaLoteria(repo, 'quina')).toBe(7);

    expect(await repo.listar('quina')).toEqual([]);
    expect(await repo.listar('megasena')).toEqual(antesMega); // inclui conferidoAte e nomes
    expect(await repo.listar('lotofacil')).toEqual(antesLoto);
    expect(await repo.listarIds()).toHaveLength(7);
  });

  it('loteria sem jogos: devolve 0 e não mexe em nada', async () => {
    const repo = criar();
    await repo.gravar(jogosDe('megasena', 2));
    expect(await apagarJogosDaLoteria(repo, 'quina')).toBe(0);
    expect(await repo.listar()).toHaveLength(2);
    // Repetir também é inofensivo.
    expect(await apagarJogosDaLoteria(repo, 'megasena')).toBe(2);
    expect(await apagarJogosDaLoteria(repo, 'megasena')).toBe(0);
  });
});

describe('apagarDaLoteria no IndexedDB', () => {
  it('não apaga registros inválidos da loteria (são pulados, nunca apagados)', async () => {
    const fabrica = new IDBFactory();
    const repo = new RepositorioIndexedDB(fabrica);
    await repo.gravar(jogosDe('quina', 2));
    // Registro estragado, mas com loteria 'quina' (cai no índice).
    const banco = await new Promise<IDBDatabase>((ok, erro) => {
      const p = fabrica.open('forca-loterias-jogos', 1);
      p.onsuccess = () => ok(p.result);
      p.onerror = () => erro(p.error);
    });
    await new Promise<void>((ok, erro) => {
      const t = banco.transaction('jogos', 'readwrite');
      t.objectStore('jogos').put({ id: 'ruim', loteria: 'quina', dezenas: 'xx' });
      t.oncomplete = () => ok();
      t.onerror = () => erro(t.error);
    });
    banco.close();

    expect(await repo.apagarDaLoteria('quina')).toBe(2);
    expect(await repo.listarIds()).toEqual(['ruim']);
    await repo.fechar();
  });

  it('falha no meio da transação: nada é apagado (tudo ou nada)', async () => {
    const repo = new RepositorioIndexedDB(new IDBFactory());
    await repo.gravar([...jogosDe('quina', 5), ...jogosDe('megasena', 2)]);
    const banco = await (repo as unknown as { obterBanco(): Promise<IDBDatabase> }).obterBanco();
    const original = banco.transaction.bind(banco);
    // A transação de apagar aborta logo depois de criada: nenhuma exclusão pode valer.
    banco.transaction = ((...args: Parameters<IDBDatabase['transaction']>) => {
      const t = original(...args);
      if (args[1] === 'readwrite') queueMicrotask(() => t.abort());
      return t;
    }) as IDBDatabase['transaction'];
    await expect(repo.apagarDaLoteria('quina')).rejects.toThrow();
    banco.transaction = original;
    expect(await repo.listar('quina')).toHaveLength(5);
    expect(await repo.listar('megasena')).toHaveLength(2);
    await repo.fechar();
  });
});

describe('volume', () => {
  it('10.000 jogos da Lotofácil: apaga todos e só eles (repositório em memória)', async () => {
    const repo = new RepositorioEmMemoria();
    await repo.gravar([...jogosDe('lotofacil', 10000), ...jogosDe('quina', 50)]);
    expect(await apagarJogosDaLoteria(repo, 'lotofacil')).toBe(10000);
    expect(await repo.listar('lotofacil')).toEqual([]);
    expect(await repo.listar('quina')).toHaveLength(50);
  });

  // O fake-indexeddb apaga índices em tempo QUADRÁTICO (1.250 jogos: 0,8 s; 5.000: 13 s; 10.000: 48 s),
  // o que é defeito do fake, não do navegador. Aqui 2.500 jogos provam a lógica em fatias; os 10.000
  // foram medidos num Chrome de verdade (ver app/README.md).
  it('2.500 jogos no IndexedDB falso: apaga todos em uma transação sem tocar nas outras loterias', async () => {
    const repo = new RepositorioIndexedDB(new IDBFactory());
    await repo.gravar([...jogosDe('lotofacil', 2500), ...jogosDe('quina', 50)]);
    expect(await apagarJogosDaLoteria(repo, 'lotofacil')).toBe(2500);
    expect(await repo.listar('lotofacil')).toEqual([]);
    expect(await repo.listar('quina')).toHaveLength(50);
    await repo.fechar();
  }, 60000);
});
