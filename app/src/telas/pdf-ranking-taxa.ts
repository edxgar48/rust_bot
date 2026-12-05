// PDF da tabela "Taxa histórica" (ranking_taxa), para imprimir como a tabela de força.
// Só formata o que a seção já mostra (linhas prontas de ranking-taxa.ts): nada é recalculado.
// Sem Svelte e sem rede.
import { montarPdf, PaginaPdf, ALTURA_A4, LARGURA_A4 } from '../lib/pdf';
import { doisDigitos } from '../lib/numeros';
import { textos } from '../lib/textos';
import type { LinhaRanking } from './ranking-taxa';

const MARGEM = 40;
const TOPO_TABELA = 150;
const ALTURA_LINHA = 15;
const LINHAS_POR_PAGINA = 40;
const RODAPE = ALTURA_A4 - 48;

export interface EntradaPdfRankingTaxa {
  readonly nomeLoteria: string;
  /** "Para o concurso X · dados até o concurso Y", o mesmo da tela. */
  readonly subtitulo: string;
  readonly perfilJanela: string;
  readonly taxaAcaso: string;
  readonly linhas: readonly LinhaRanking[];
  readonly geradoEm: Date;
}

/** Nome do arquivo: taxa-historica-<loteria>-<data AAAA-MM-DD>.pdf (a tela não traz o concurso). */
export function nomeDoArquivoRankingTaxa(slug: string, geradoEm: Date): string {
  return `taxa-historica-${slug}-${geradoEm.toISOString().slice(0, 10)}.pdf`;
}

function cabecalho(pagina: PaginaPdf, entrada: EntradaPdfRankingTaxa): void {
  const p = textos.rankingTaxa.pdf;
  pagina.texto(MARGEM, 62, 20, p.titulo(entrada.nomeLoteria), 'negrito');
  pagina.texto(MARGEM, 82, 11, entrada.subtitulo);
  pagina.texto(MARGEM, 97, 9, entrada.perfilJanela);
  pagina.texto(MARGEM, 110, 9, textos.rankingTaxa.taxaAcaso(entrada.taxaAcaso));
  pagina.texto(
    MARGEM,
    123,
    9,
    p.geradoEm(
      entrada.geradoEm.toLocaleString('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'America/Sao_Paulo',
      }),
    ),
  );
}

function tabela(pagina: PaginaPdf, linhas: readonly LinhaRanking[]): void {
  const largura = LARGURA_A4 - 2 * MARGEM;
  const x = MARGEM;
  const col = {
    dezena: x + 40,
    posicaoA: x + 110,
    notaA: x + 190,
    diferenca: x + 285,
    indice: x + 365,
    posicaoB: x + 440,
    notaB: x + largura,
  };
  const c = textos.rankingTaxa.pdf.colunas;
  pagina.retanguloCinza(x, TOPO_TABELA - 12, largura, 17, 0.9);
  pagina.textoDireita(col.dezena, TOPO_TABELA, 9, c.dezena, 'negrito');
  pagina.textoDireita(col.posicaoA, TOPO_TABELA, 9, c.posicaoA, 'negrito');
  pagina.textoDireita(col.notaA, TOPO_TABELA, 9, c.notaA, 'negrito');
  pagina.textoDireita(col.diferenca, TOPO_TABELA, 9, c.diferenca, 'negrito');
  pagina.textoDireita(col.indice, TOPO_TABELA, 9, c.indice, 'negrito');
  pagina.textoDireita(col.posicaoB, TOPO_TABELA, 9, c.posicaoB, 'negrito');
  pagina.textoDireita(col.notaB, TOPO_TABELA, 9, c.notaB, 'negrito');
  linhas.forEach((l, i) => {
    const y = TOPO_TABELA + 18 + i * ALTURA_LINHA;
    if (i % 2 === 1) pagina.retanguloCinza(x, y - 11, largura, ALTURA_LINHA, 0.96);
    pagina.textoDireita(col.dezena, y, 11, doisDigitos(l.dezena), 'negrito');
    pagina.textoDireita(col.posicaoA, y, 10, `${l.posicaoA}º`);
    pagina.textoDireita(col.notaA, y, 10, l.notaA);
    pagina.textoDireita(col.diferenca, y, 10, l.diferenca);
    pagina.textoDireita(col.indice, y, 10, `${l.posicaoIndice}º`);
    pagina.textoDireita(col.posicaoB, y, 10, `${l.posicaoB}º`);
    pagina.textoDireita(col.notaB, y, 10, l.notaB);
  });
  const yFim = TOPO_TABELA + 18 + linhas.length * ALTURA_LINHA - 11;
  pagina.linha(x, yFim, x + largura, yFim);
}

/** Gera os bytes do PDF: até 40 dezenas por página, na ordem da Posição A. */
export function gerarPdfRankingTaxa(entrada: EntradaPdfRankingTaxa): Uint8Array {
  const total = Math.max(1, Math.ceil(entrada.linhas.length / LINHAS_POR_PAGINA));
  const paginas: PaginaPdf[] = [];
  for (let p = 0; p < total; p++) {
    const pagina = new PaginaPdf();
    cabecalho(pagina, entrada);
    tabela(pagina, entrada.linhas.slice(p * LINHAS_POR_PAGINA, (p + 1) * LINHAS_POR_PAGINA));
    pagina.linha(MARGEM, RODAPE - 12, LARGURA_A4 - MARGEM, RODAPE - 12);
    pagina.texto(MARGEM, RODAPE, 8, textos.rankingTaxa.pdf.aviso);
    pagina.textoDireita(
      LARGURA_A4 - MARGEM,
      RODAPE + 14,
      8,
      textos.rankingTaxa.pdf.pagina(p + 1, total),
    );
    paginas.push(pagina);
  }
  return montarPdf(paginas, {
    titulo: textos.rankingTaxa.pdf.titulo(entrada.nomeLoteria),
    criadoEm: entrada.geradoEm,
  });
}
