import { describe, expect, it } from 'vitest';
import { gerarPdfRankingTaxa, nomeDoArquivoRankingTaxa } from './pdf-ranking-taxa';
import type { LinhaRanking } from './ranking-taxa';

function linhas(n: number): LinhaRanking[] {
  return Array.from({ length: n }, (_, i) => ({
    dezena: i + 1,
    posicaoA: i + 1,
    notaA: '0,5902',
    diferenca: '+0,0178',
    posicaoIndice: i + 1,
    posicaoB: i + 1,
    notaB: '0,5000',
  }));
}

const base = {
  nomeLoteria: 'Lotofácil',
  subtitulo: 'Para o concurso 3000 · dados até o concurso 2999',
  perfilJanela: 'Perfil padrão',
  taxaAcaso: '0,6000',
  geradoEm: new Date('2026-12-05T12:00:00Z'),
};

const texto = (b: Uint8Array) => new TextDecoder('latin1').decode(b);

describe('pdf-ranking-taxa', () => {
  it('gera um PDF válido e determinístico', () => {
    const a = gerarPdfRankingTaxa({ ...base, linhas: linhas(25) });
    const b = gerarPdfRankingTaxa({ ...base, linhas: linhas(25) });
    expect(texto(a).startsWith('%PDF-1.4')).toBe(true);
    expect(texto(a).trimEnd().endsWith('%%EOF')).toBe(true);
    expect(a).toEqual(b);
  });

  it('pagina a cada 40 dezenas', () => {
    expect(texto(gerarPdfRankingTaxa({ ...base, linhas: linhas(25) }))).toContain('/Count 1');
    expect(texto(gerarPdfRankingTaxa({ ...base, linhas: linhas(100) }))).toContain('/Count 3');
  });

  it('nomeia o arquivo com loteria e data', () => {
    expect(nomeDoArquivoRankingTaxa('quina', base.geradoEm)).toBe(
      'taxa-historica-quina-2026-12-05.pdf',
    );
  });
});
