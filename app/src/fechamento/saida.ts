// Saída do fechamento (9.5): nome dos jogos salvos e arquivo de texto. Funções puras (a data
// entra como argumento); todo o texto vem de `textos.fechamento`.
import { textos } from '../lib/textos';
import type { ResultadoFechamento } from './tipos';

/** Data local do aparelho como AAAA-MM-DD (o dia que a pessoa vê, não o do UTC). */
export function dataLocalIso(agora: Date): string {
  const dois = (n: number): string => String(n).padStart(2, '0');
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
}

/** Dezenas com 2 dígitos separadas por espaço: "01 02 15". */
export function formatarDezenas(dezenas: readonly number[]): string {
  return dezenas.map((d) => String(d).padStart(2, '0')).join(' ');
}

/** Nome de um jogo salvo: "Fechamento 2026-11-25 #3" (`indice` conta de 1, como na lista da tela). */
export function nomeDoJogoSalvo(agora: Date, indice: number): string {
  return textos.fechamento.saida.nomeJogo(dataLocalIso(agora), indice);
}

/** Nome do arquivo de texto: fechamento-lotofacil-AAAA-MM-DD.txt. */
export function nomeDoArquivoFechamento(agora: Date): string {
  return `fechamento-lotofacil-${dataLocalIso(agora)}.txt`;
}

/**
 * Conteúdo do arquivo: cabeçalho (linhas que começam com "#": universo, cobertura pedida e
 * VERIFICADA, regra de faixa quando houve, nº de jogos e o aviso de que a cobertura não muda a chance) e uma linha por jogo,
 * dezenas com 2 dígitos. Termina com quebra de linha; mesma entrada, mesmos bytes.
 */
export function textoDoFechamento(
  resultado: ResultadoFechamento,
  agora: Date,
  /** Descrição da regra de exclusão por faixa (9.7), ou nada se não havia regra: vira a linha "# regra: ...". */
  regra?: string | null,
): string {
  const a = textos.fechamento.saida.arquivo;
  const r = textos.fechamento.tela.resultado;
  const verificada = resultado.verificacao.cobertura;
  const cabecalho = [
    a.titulo,
    a.geradoEm(dataLocalIso(agora)),
    a.universo(resultado.universo.length, formatarDezenas(resultado.universo)),
    r.pedida(resultado.coberturaPedida),
    verificada === null ? r.verificadaNenhuma : r.verificada(verificada),
    ...(regra ? [a.regra(regra)] : []),
    a.jogos(resultado.jogos.length),
    a.aviso,
  ].map((linha) => `# ${linha}`);
  return `${[...cabecalho, ...resultado.jogos.map(formatarDezenas)].join('\n')}\n`;
}
