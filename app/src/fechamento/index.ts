export * from './tipos';
export { gerarFechamento } from './gerador';
export { jogosForaDasFaixas, verificarCobertura } from './verificador';
export {
  FAIXA_MOLDURA_PADRAO,
  MIOLO,
  MOLDURA,
  avaliarFaixa,
  faixaEspelhada,
  type ViabilidadeFaixa,
} from './faixa';
export { executarFechamento, TETO_JOGOS, TETO_TEMPO_MS } from './execucao';
export type { OpcoesExecucao, SaidaFechamento } from './execucao';
export {
  dataLocalIso,
  formatarDezenas,
  nomeDoArquivoFechamento,
  nomeDoJogoSalvo,
  textoDoFechamento,
} from './saida';
