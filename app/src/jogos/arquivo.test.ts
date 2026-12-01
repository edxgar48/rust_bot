// Arquivo de backup dos jogos: formato, leitura defensiva e plano de importação.
import { describe, expect, it } from 'vitest';
import {
  FORMATO_ARQUIVO,
  MAXIMO_ITENS_ARQUIVO,
  TAMANHO_MAXIMO_ARQUIVO,
  VERSAO_ARQUIVO,
  lerArquivoJogos,
  nomeDoArquivo,
  planejarImportacao,
  serializarJogos,
} from './arquivo';
import type { Slug } from '../dados/tipos';
import type { JogoSalvo } from './jogo';
import { MAXIMO_JOGOS_POR_LOTERIA, MAXIMO_JOGOS_TOTAL } from './limites';

const AGORA = new Date('2026-10-15T12:00:00Z');

function jogo(parte: Partial<JogoSalvo> = {}): JogoSalvo {
  return {
    id: 'a1',
    loteria: 'quina',
    nome: null,
    dezenas: [1, 2, 3, 4, 5],
    criadoEm: '2026-10-14T10:00:00.000Z',
    conferidoAte: null,
    ...parte,
  };
}

function ids(prefixo = 'novo'): () => string {
  let n = 0;
  return () => `${prefixo}${++n}`;
}

describe('serializar e ler', () => {
  it('ida e volta preserva todos os jogos; é JSON versionado com LF no fim', () => {
    const jogos = [jogo({ nome: 'Meu jogo' }), jogo({ id: 'b2', dezenas: [6, 7, 8, 9, 10] })];
    const texto = serializarJogos(jogos, AGORA);
    expect(texto.endsWith('}\n')).toBe(true);
    expect(texto).not.toContain('\r');
    const bruto = JSON.parse(texto) as Record<string, unknown>;
    expect(bruto.formato).toBe(FORMATO_ARQUIVO);
    expect(bruto.versao).toBe(VERSAO_ARQUIVO);
    expect(bruto.exportadoEm).toBe(AGORA.toISOString());
    const lido = lerArquivoJogos(texto);
    expect(lido).toEqual({ ok: true, itens: JSON.parse(JSON.stringify(jogos)) });
  });

  it('é determinístico: mesma entrada, mesmos bytes', () => {
    expect(serializarJogos([jogo()], AGORA)).toBe(serializarJogos([jogo()], AGORA));
  });

  it('nome do arquivo leva a data', () => {
    expect(nomeDoArquivo(AGORA)).toBe('jogos-forca-loterias-2026-10-15.json');
  });

  it('ignora campos desconhecidos no envelope e aceita BOM', () => {
    const texto = `${String.fromCharCode(0xfeff)}${JSON.stringify({ formato: FORMATO_ARQUIVO, versao: 1, jogos: [], futuro: { x: 1 } })}`;
    expect(lerArquivoJogos(texto)).toEqual({ ok: true, itens: [] });
  });

  it.each([
    ['malformado', '{"formato": '],
    ['malformado', ''],
    ['malformado', 'nao é json'],
    ['formato', '[]'],
    ['formato', 'null'],
    ['formato', '42'],
    ['formato', JSON.stringify({ versao: 1, jogos: [] })],
    ['formato', JSON.stringify({ formato: 'outro', versao: 1, jogos: [] })],
    ['formato', JSON.stringify({ formato: FORMATO_ARQUIVO, jogos: [] })],
    ['formato', JSON.stringify({ formato: FORMATO_ARQUIVO, versao: '1', jogos: [] })],
    ['formato', JSON.stringify({ formato: FORMATO_ARQUIVO, versao: 0, jogos: [] })],
    ['formato', JSON.stringify({ formato: FORMATO_ARQUIVO, versao: 1 })],
    ['formato', JSON.stringify({ formato: FORMATO_ARQUIVO, versao: 1, jogos: {} })],
    ['versao', JSON.stringify({ formato: FORMATO_ARQUIVO, versao: 2, jogos: [] })],
  ])('recusa (%s): %s', (motivo, texto) => {
    expect(lerArquivoJogos(texto)).toEqual({ ok: false, motivo });
  });

  it('recusa arquivo grande demais', () => {
    expect(lerArquivoJogos(' '.repeat(TAMANHO_MAXIMO_ARQUIVO + 1))).toEqual({
      ok: false,
      motivo: 'grande',
    });
  });
});

describe('teto de itens', () => {
  const arquivoCom = (n: number): string =>
    JSON.stringify({
      formato: FORMATO_ARQUIVO,
      versao: 1,
      jogos: Array.from({ length: n }, () => 0),
    });

  it('aceita até o teto e recusa o arquivo inteiro acima dele', () => {
    expect(MAXIMO_ITENS_ARQUIVO).toBe(13000); // a soma dos tetos por loteria
    expect(MAXIMO_ITENS_ARQUIVO).toBe(MAXIMO_JOGOS_TOTAL);
    const ok = lerArquivoJogos(arquivoCom(MAXIMO_ITENS_ARQUIVO));
    expect(ok.ok && ok.itens.length).toBe(MAXIMO_ITENS_ARQUIVO);
    expect(lerArquivoJogos(arquivoCom(MAXIMO_ITENS_ARQUIVO + 1))).toEqual({
      ok: false,
      motivo: 'grande',
    });
  });
});

describe('planejarImportacao', () => {
  it('id ocupado no armazenamento (registro inválido que a lista não mostra) ganha id novo', () => {
    const plano = planejarImportacao([], [jogo({ id: 'ruim' })], ids('g'), ['ruim']);
    expect(plano.novos.map((j) => j.id)).toEqual(['g1']);
  });

  it('importa jogos válidos e conta os inválidos', () => {
    const itens = [
      jogo({ id: 'x1' }),
      { ...jogo({ id: 'x2' }), dezenas: [1, 2] },
      'lixo',
      null,
      { ...jogo({ id: 'x3' }), loteria: 'timemania' },
      jogo({ id: 'x4', dezenas: [9, 8, 7, 6, 5] }),
    ];
    const plano = planejarImportacao([], itens, ids());
    expect(plano.novos.map((j) => j.id)).toEqual(['x1', 'x4']);
    expect(plano.novos[1]!.dezenas).toEqual([5, 6, 7, 8, 9]);
    expect(plano.invalidos).toBe(4);
    expect(plano.ignorados).toBe(0);
  });

  it('não duplica jogo idêntico: já salvo, ou repetido no próprio arquivo', () => {
    const existente = jogo({ id: 'e1', nome: 'Antigo' });
    const itens = [
      jogo({ id: 'n1', nome: 'Outro nome', dezenas: [5, 4, 3, 2, 1] }), // igual ao existente
      jogo({ id: 'n2', dezenas: [10, 11, 12, 13, 14] }),
      jogo({ id: 'n3', dezenas: [10, 11, 12, 13, 14], nome: 'repetido' }),
      jogo({ id: 'n4', loteria: 'megasena', dezenas: [1, 2, 3, 4, 5, 6] }),
    ];
    const plano = planejarImportacao([existente], itens, ids());
    expect(plano.novos.map((j) => j.id)).toEqual(['n2', 'n4']);
    expect(plano.ignorados).toBe(2);
    expect(plano.invalidos).toBe(0);
  });

  it('id que já existe com outro conteúdo ganha id novo e nunca sobrescreve', () => {
    const existente = jogo({ id: 'igual', dezenas: [1, 2, 3, 4, 5] });
    const plano = planejarImportacao(
      [existente],
      [jogo({ id: 'igual', dezenas: [6, 7, 8, 9, 10] })],
      ids('gerado'),
    );
    expect(plano.novos).toHaveLength(1);
    expect(plano.novos[0]!.id).toBe('gerado1');
    expect(plano.novos[0]!.dezenas).toEqual([6, 7, 8, 9, 10]);
  });

  it('dois itens do arquivo com o mesmo id e conteúdo diferente: ambos entram, com ids distintos', () => {
    const plano = planejarImportacao(
      [],
      [jogo({ id: 'z' }), jogo({ id: 'z', dezenas: [6, 7, 8, 9, 10] })],
      ids(),
    );
    expect(new Set(plano.novos.map((j) => j.id)).size).toBe(2);
  });

  it('arquivo vazio: nada entra', () => {
    expect(planejarImportacao([jogo()], [], ids())).toEqual({
      novos: [],
      ignorados: 0,
      invalidos: 0,
      foraDoTeto: 0,
      foraDoTetoPorLoteria: {},
    });
  });
});

describe('conferidoAte no arquivo de backup (6.4)', () => {
  it('exportar e importar preservam a marca; a versão do formato continua 1', () => {
    const texto = serializarJogos(
      [jogo({ conferidoAte: 7141 }), jogo({ id: 'b2', conferidoAte: null })],
      AGORA,
    );
    expect(JSON.parse(texto).versao).toBe(1);
    const leitura = lerArquivoJogos(texto);
    expect(leitura.ok).toBe(true);
    if (!leitura.ok) return;
    const plano = planejarImportacao([], leitura.itens.slice(0, 1));
    expect(plano.novos[0]?.conferidoAte).toBe(7141);
  });

  it('arquivo antigo (sem o campo) importa e fica sem marca', () => {
    const antigo = {
      formato: 'forca-loterias-jogos',
      versao: 1,
      exportadoEm: AGORA.toISOString(),
      jogos: [
        {
          id: 'a1',
          loteria: 'quina',
          nome: null,
          dezenas: [1, 2, 3, 4, 5],
          criadoEm: AGORA.toISOString(),
        },
      ],
    };
    const leitura = lerArquivoJogos(JSON.stringify(antigo));
    expect(leitura.ok).toBe(true);
    if (!leitura.ok) return;
    const plano = planejarImportacao([], leitura.itens);
    expect(plano.invalidos).toBe(0);
    expect(plano.novos).toHaveLength(1);
    expect(plano.novos[0]?.conferidoAte).toBeNull();
  });

  it('marca inválida no arquivo é ignorada (sem marca), sem recusar o jogo', () => {
    const item = { ...jogo(), conferidoAte: -5 };
    const plano = planejarImportacao([], [item]);
    expect(plano.invalidos).toBe(0);
    expect(plano.novos[0]?.conferidoAte).toBeNull();
  });
});

// ---------------------------------------------------------------- tetos por loteria (2026-12-01)

/** As primeiras `quantidade` combinações de `k` números de `pool`, em ordem lexicográfica. */
function combinacoesDe(pool: readonly number[], k: number, quantidade: number): number[][] {
  const n = pool.length;
  const saida: number[][] = [];
  const idx = Array.from({ length: k }, (_, i) => i);
  while (saida.length < quantidade) {
    saida.push(idx.map((i) => pool[i] as number));
    let i = k - 1;
    while (i >= 0 && idx[i] === n - k + i) i--;
    if (i < 0) break;
    idx[i] = (idx[i] as number) + 1;
    for (let j = i + 1; j < k; j++) idx[j] = (idx[j - 1] as number) + 1;
  }
  return saida;
}

const faixa = (de: number, ate: number): number[] =>
  Array.from({ length: ate - de + 1 }, (_, i) => de + i);

/** Parâmetros do pior caso de tamanho: mais dezenas por jogo e dezenas de 2 algarismos. */
const PIOR_CASO: Record<Slug, { pool: number[]; dezenas: number }> = {
  lotofacil: { pool: faixa(1, 25), dezenas: 20 },
  megasena: { pool: faixa(10, 60), dezenas: 20 },
  quina: { pool: faixa(10, 80), dezenas: 15 },
  lotomania: { pool: faixa(10, 99), dezenas: 50 },
};

/** Um backup cheio: o teto de cada loteria, jogos distintos, ids UUID, nomes de 40 caracteres. */
function jogosNoTeto(
  dezenasDe: (slug: Slug) => { pool: number[]; dezenas: number },
  nome: string | null,
): JogoSalvo[] {
  const saida: JogoSalvo[] = [];
  for (const slug of Object.keys(MAXIMO_JOGOS_POR_LOTERIA) as Slug[]) {
    const { pool, dezenas } = dezenasDe(slug);
    const combos = combinacoesDe(pool, dezenas, MAXIMO_JOGOS_POR_LOTERIA[slug]);
    combos.forEach((d, i) =>
      saida.push({
        id: `${slug.padEnd(9, 'x')}-${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`,
        loteria: slug,
        nome,
        dezenas: d,
        criadoEm: '2026-12-01T12:34:56.789Z',
        conferidoAte: 7141,
      }),
    );
  }
  return saida;
}

describe('backup do tamanho máximo (13.000 jogos)', () => {
  const QUANTIDADE_REAL: Record<Slug, { pool: number[]; dezenas: number }> = {
    lotofacil: { pool: faixa(1, 25), dezenas: 15 },
    megasena: { pool: faixa(1, 60), dezenas: 6 },
    quina: { pool: faixa(1, 80), dezenas: 5 },
    lotomania: { pool: faixa(0, 99), dezenas: 50 },
  };

  it('o backup típico cheio (15 dezenas na Lotofácil) cabe com folga de mais que o dobro', () => {
    const jogos = jogosNoTeto((s) => QUANTIDADE_REAL[s], 'Fechamento 2026-12-01 #1234');
    expect(jogos).toHaveLength(13000);
    const texto = serializarJogos(jogos, AGORA);
    expect(texto.length).toBeLessThan(TAMANHO_MAXIMO_ARQUIVO / 2);
  });

  it('o pior caso (20 dezenas, nomes de 40 emojis) exporta e importa inteiro: nada é recusado', () => {
    const nomeMaximo = '\u{1F600}'.repeat(40); // 40 caracteres, 160 bytes em UTF-8
    const jogos = jogosNoTeto((s) => PIOR_CASO[s], nomeMaximo);
    expect(jogos).toHaveLength(MAXIMO_ITENS_ARQUIVO);
    const texto = serializarJogos(jogos, AGORA);
    // O limite vale em caracteres (`lerArquivoJogos`) e em bytes (o seletor de arquivo da tela).
    expect(texto.length).toBeLessThanOrEqual(TAMANHO_MAXIMO_ARQUIVO);
    expect(new TextEncoder().encode(texto).length).toBeLessThanOrEqual(TAMANHO_MAXIMO_ARQUIVO);
    const leitura = lerArquivoJogos(texto);
    expect(leitura.ok).toBe(true);
    if (!leitura.ok) return;
    expect(leitura.itens).toHaveLength(13000);
    const plano = planejarImportacao([], leitura.itens);
    expect(plano).toMatchObject({ ignorados: 0, invalidos: 0, foraDoTeto: 0 });
    expect(plano.novos).toHaveLength(13000);
  }, 30000);

  it('um item além da soma dos tetos recusa o arquivo (`grande`), nunca uma gravação parcial', () => {
    const itens = Array.from({ length: MAXIMO_ITENS_ARQUIVO + 1 }, () => 0);
    expect(
      lerArquivoJogos(JSON.stringify({ formato: FORMATO_ARQUIVO, versao: 1, jogos: itens })),
    ).toEqual({ ok: false, motivo: 'grande' });
  });
});

describe('planejarImportacao: teto por loteria', () => {
  const quina = (i: number): JogoSalvo =>
    jogo({ id: `q${i}`, loteria: 'quina', dezenas: [1, 2, 3, 4, 6 + i] });
  const maximos = { lotofacil: 5, megasena: 3, quina: 3, lotomania: 3 };

  it('os primeiros do arquivo entram até encher; o resto fica de fora e é contado', () => {
    const itens = [0, 1, 2, 3, 4].map((i) => quina(i));
    const plano = planejarImportacao([], itens, ids(), [], maximos);
    expect(plano.novos.map((j) => j.id)).toEqual(['q0', 'q1', 'q2']);
    expect(plano.foraDoTeto).toBe(2);
    expect(plano.foraDoTetoPorLoteria).toEqual({ quina: 2 });
    expect(plano.ignorados).toBe(0);
    expect(plano.invalidos).toBe(0);
  });

  it('conta o que o aparelho já tem DA MESMA loteria (e só dela)', () => {
    const existentes = [quina(70), quina(71)];
    const lota = jogo({
      id: 'l',
      loteria: 'lotofacil',
      dezenas: Array.from({ length: 15 }, (_, i) => i + 1),
    });
    const itens = [quina(0), quina(1), lota];
    const plano = planejarImportacao([...existentes, lota], itens, ids(), [], maximos);
    // Quina: 2 existentes + 1 que cabe; o 2º novo fica de fora. A Lotofácil (repetida) é ignorada.
    expect(plano.novos.map((j) => j.id)).toEqual(['q0']);
    expect(plano.foraDoTeto).toBe(1);
    expect(plano.ignorados).toBe(1);
  });

  it('loteria já cheia: nada entra dela, nada é apagado, e as outras loterias entram normalmente', () => {
    const existentes = [quina(70), quina(71), quina(72)];
    const mega = jogo({ id: 'm1', loteria: 'megasena', dezenas: [1, 2, 3, 4, 5, 6] });
    const plano = planejarImportacao(existentes, [quina(0), mega], ids(), [], maximos);
    expect(plano.novos.map((j) => j.id)).toEqual(['m1']);
    expect(plano.foraDoTetoPorLoteria).toEqual({ quina: 1 });
  });

  it('repetido de um jogo que ficou de fora é ignorado, não contado duas vezes', () => {
    const cheio = [quina(0), quina(1), quina(2)];
    const extra = quina(3);
    const plano = planejarImportacao(
      [],
      [...cheio, extra, { ...extra, id: 'copia' }],
      ids(),
      [],
      maximos,
    );
    expect(plano.foraDoTeto).toBe(1);
    expect(plano.ignorados).toBe(1);
  });

  it('inválidos e repetidos não consomem o teto', () => {
    const plano = planejarImportacao(
      [],
      ['lixo', quina(0), quina(0), quina(1), quina(2), quina(3)],
      ids(),
      [],
      maximos,
    );
    expect(plano.novos).toHaveLength(3);
    expect(plano.invalidos).toBe(1);
    expect(plano.ignorados).toBe(1);
    expect(plano.foraDoTeto).toBe(1);
  });

  it('com os tetos reais: 1.001 Quina novas num arquivo, 1.000 entram e 1 fica de fora', () => {
    const itens = combinacoesDe(faixa(1, 80), 5, 1001).map((dezenas, i) =>
      jogo({ id: `r${i}`, loteria: 'quina', dezenas }),
    );
    const plano = planejarImportacao([], itens, ids());
    expect(plano.novos).toHaveLength(1000);
    expect(plano.foraDoTeto).toBe(1);
    expect(plano.foraDoTetoPorLoteria).toEqual({ quina: 1 });
  });
});
