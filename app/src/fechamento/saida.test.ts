// Arquivo de texto e nomes da saída do fechamento (9.5): conteúdo exato, não por "parece".
import { describe, expect, it } from 'vitest';
import { textos } from '../lib/textos';
import { gerarFechamento } from './gerador';
import {
  dataLocalIso,
  formatarDezenas,
  nomeDoArquivoFechamento,
  nomeDoJogoSalvo,
  textoDoFechamento,
} from './saida';
import type { ResultadoFechamento } from './tipos';

// Hora local no fim do dia: o UTC já seria o dia seguinte em fusos a oeste; a data é a local.
const AGORA = new Date(2026, 10, 25, 23, 30, 0);

const faixa = (de: number, ate: number): number[] =>
  Array.from({ length: ate - de + 1 }, (_, i) => de + i);

function resultado(parte: Partial<ResultadoFechamento> = {}): ResultadoFechamento {
  return {
    universo: faixa(1, 16),
    coberturaPedida: 14,
    coberturaAlvo: 14,
    jogos: [faixa(1, 15), [...faixa(1, 14), 16]],
    verificacao: {
      sorteiosVerificados: 16,
      piorAcerto: 14,
      cobertura: 14,
      distribuicao: new Array<number>(16).fill(0),
    },
    avisos: [],
    ...parte,
  };
}

describe('nomes e datas', () => {
  it('a data é a local do aparelho, AAAA-MM-DD', () => {
    expect(dataLocalIso(AGORA)).toBe('2026-11-25');
    expect(dataLocalIso(new Date(2026, 0, 5, 0, 0, 1))).toBe('2026-01-05');
  });

  it('nome do jogo salvo: "Fechamento <data> #n" e cabe no limite de 40 caracteres', () => {
    expect(nomeDoJogoSalvo(AGORA, 1)).toBe('Fechamento 2026-11-25 #1');
    expect(nomeDoJogoSalvo(AGORA, 1423)).toBe('Fechamento 2026-11-25 #1423');
    expect(Array.from(nomeDoJogoSalvo(AGORA, 99999)).length).toBeLessThanOrEqual(40);
  });

  it('nome do arquivo termina em .txt e leva a data', () => {
    expect(nomeDoArquivoFechamento(AGORA)).toBe('fechamento-lotofacil-2026-11-25.txt');
  });

  it('dezenas com 2 dígitos', () => {
    expect(formatarDezenas([1, 9, 10, 25])).toBe('01 09 10 25');
  });
});

describe('textoDoFechamento', () => {
  it('cabeçalho com universo e cobertura verificada, depois uma linha por jogo', () => {
    const texto = textoDoFechamento(resultado(), AGORA);
    expect(texto.endsWith('\n')).toBe(true);
    expect(texto.split('\n')).toEqual([
      '# Fechamento de jogos - Lotofácil',
      '# Gerado em 2026-11-25',
      '# Universo (16 dezenas): 01 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16',
      '# Cobertura pedida: 14 pontos',
      '# Cobertura verificada: 14 pontos',
      '# Jogos de 15 dezenas: 2',
      `# ${textos.fechamento.saida.arquivo.aviso}`,
      '01 02 03 04 05 06 07 08 09 10 11 12 13 14 15',
      '01 02 03 04 05 06 07 08 09 10 11 12 13 14 16',
      '',
    ]);
  });

  it('mostra a verificada (não a pedida) quando elas diferem, e "nenhuma" quando < 11', () => {
    const reduzida = textoDoFechamento(
      resultado({
        coberturaPedida: 14,
        verificacao: { ...resultado().verificacao, piorAcerto: 13, cobertura: 13 },
      }),
      AGORA,
    );
    expect(reduzida).toContain(
      '# Cobertura pedida: 14 pontos\n# Cobertura verificada: 13 pontos\n',
    );
    const nenhuma = textoDoFechamento(
      resultado({ verificacao: { ...resultado().verificacao, piorAcerto: 9, cobertura: null } }),
      AGORA,
    );
    expect(nenhuma).toContain('# Cobertura verificada: nenhuma (menos de 11 pontos)');
  });

  it('com regra de faixa: linha "# regra: ..." entre a cobertura verificada e o número de jogos', () => {
    const regra = 'Moldura de 9 a 10 dezenas por jogo (miolo de 5 a 6)';
    const linhas = textoDoFechamento(resultado(), AGORA, regra).split('\n');
    expect(linhas.slice(3, 7)).toEqual([
      '# Cobertura pedida: 14 pontos',
      '# Cobertura verificada: 14 pontos',
      `# regra: ${regra}`,
      '# Jogos de 15 dezenas: 2',
    ]);
    // Sem regra (ou vazia): o arquivo é exatamente o de antes.
    expect(textoDoFechamento(resultado(), AGORA, null)).toBe(textoDoFechamento(resultado(), AGORA));
    expect(textoDoFechamento(resultado(), AGORA, '')).not.toContain('# regra');
  });

  it('só as linhas de jogo não começam com "#", todas com 15 dezenas de 2 dígitos', () => {
    const real = gerarFechamento({ universo: faixa(1, 17), cobertura: 13 });
    const linhas = textoDoFechamento(real, AGORA).split('\n').filter(Boolean);
    const jogos = linhas.filter((l) => !l.startsWith('#'));
    expect(jogos).toHaveLength(real.jogos.length);
    expect(jogos.every((l) => /^(\d\d )+\d\d$/.test(l) && l.split(' ').length === 15)).toBe(true);
    // Lido de volta, é exatamente o conjunto gerado.
    expect(jogos.map((l) => l.split(' ').map(Number))).toEqual(real.jogos.map((j) => [...j]));
    expect(linhas.filter((l) => l.startsWith('#'))).toHaveLength(7);
  });

  it('é determinístico e nunca usa a palavra "garantia" nem sugere previsão', () => {
    const a = textoDoFechamento(resultado(), AGORA);
    expect(textoDoFechamento(resultado(), AGORA)).toBe(a);
    expect(a).not.toMatch(/garant/i);
    expect(a).toContain('não aumenta a chance de acertar o sorteio');
  });
});
