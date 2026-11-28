// Roteamento mínimo por hash: #/inicio, #/forca, #/conferir, #/estatisticas,
// #/fechamento e #/entenda (esta fora da barra: abre pelo botão de ajuda do topo).
// Funções puras (sem window), para testar sem navegador.
import { SLUGS, type Slug } from '../dados/tipos';
import { JANELAS_ESTATISTICA, type JanelaEstatistica } from '../estatisticas/estatisticas';
import { idsAbas } from './textos';

/** Rotas: as abas da barra mais a Entenda (aberta pelo botão de ajuda). */
export const ROTAS = [...idsAbas, 'entenda'] as const;
export type IdRota = (typeof ROTAS)[number];

export const ROTA_PADRAO: IdRota = 'inicio';

/** Hash da rota ("#/forca"). */
export function hashDaRota(rota: IdRota): string {
  return `#/${rota}`;
}

/**
 * Rota correspondente a um `location.hash`. Vazio, "#/", desconhecido ou
 * malformado cai na rota padrão. Barra final e parâmetros (`?x`) são ignorados.
 */
export function rotaDoHash(hash: string): IdRota {
  const m = /^#\/([^/?#]*)\/?(?:[?#].*)?$/.exec(hash);
  const nome = m?.[1] ?? '';
  return ROTAS.find((r) => r === nome) ?? ROTA_PADRAO;
}

/** Loteria padrão das telas que têm seletor de loteria. */
export const LOTERIA_PADRAO: Slug = 'lotofacil';

export function ehSlug(valor: unknown): valor is Slug {
  return SLUGS.some((s) => s === valor);
}

/** Parâmetro `loteria` de um hash como "#/forca?loteria=quina"; ausente ou inválido = `null`. */
export function loteriaDoHash(hash: string): Slug | null {
  const m = /[?&]loteria=([^&#]*)/.exec(hash);
  const valor = m?.[1] ?? null;
  return ehSlug(valor) ? valor : null;
}

/** Formas de exibição da Força (alternador Lista/Volante). */
export const EXIBICOES_FORCA = ['lista', 'volante'] as const;
export type ExibicaoForca = (typeof EXIBICOES_FORCA)[number];
export const EXIBICAO_PADRAO: ExibicaoForca = 'lista';

export function ehExibicao(valor: unknown): valor is ExibicaoForca {
  return EXIBICOES_FORCA.some((e) => e === valor);
}

/** Parâmetro `visao` ("lista" ou "volante"); ausente ou inválido = `null`. */
export function exibicaoDoHash(hash: string): ExibicaoForca | null {
  const m = /[?&]visao=([^&#]*)/.exec(hash);
  const valor = m?.[1] ?? null;
  return ehExibicao(valor) ? valor : null;
}

/** Ordens da lista da Força (7.8): pela posição na tabela de força (padrão) ou pelo G-1. */
export const ORDENS_FORCA = ['forca', 'g1'] as const;
export type OrdemForca = (typeof ORDENS_FORCA)[number];
export const ORDEM_PADRAO: OrdemForca = 'forca';

export function ehOrdem(valor: unknown): valor is OrdemForca {
  return ORDENS_FORCA.some((o) => o === valor);
}

/** Parâmetro `ordem` ("forca" ou "g1"); ausente ou inválido = `null`. */
export function ordemDoHash(hash: string): OrdemForca | null {
  const m = /[?&]ordem=([^&#]*)/.exec(hash);
  const valor = m?.[1] ?? null;
  return ehOrdem(valor) ? valor : null;
}

/** Parâmetro `dezena` (inteiro positivo de até 3 dígitos); ausente ou inválido = `null`. */
export function dezenaDoHash(hash: string): number | null {
  const m = /[?&]dezena=(\d{1,3})(?:[&#]|$)/.exec(hash);
  const n = m?.[1] === undefined ? null : Number(m[1]);
  return n !== null && n >= 1 ? n : null;
}

export interface OpcoesHashForca {
  readonly visao?: ExibicaoForca;
  /** Ordem da lista; só `g1` entra na URL (a ordem por força é a padrão). */
  readonly ordem?: OrdemForca;
  /** Dezena com o detalhe aberto. */
  readonly dezena?: number | null;
}

/**
 * Hash da Força: "#/forca?loteria=quina", com "&visao=volante" e "&dezena=20"
 * quando informados, e "&ordem=g1" quando a lista está ordenada pelo G-1.
 */
export function hashDaForca(slug: Slug, opcoes: OpcoesHashForca = {}): string {
  let hash = `${hashDaRota('forca')}?loteria=${slug}`;
  if (opcoes.visao !== undefined) hash += `&visao=${opcoes.visao}`;
  if (opcoes.ordem === 'g1') hash += '&ordem=g1';
  if (opcoes.dezena !== undefined && opcoes.dezena !== null) hash += `&dezena=${opcoes.dezena}`;
  return hash;
}

/**
 * Seções da aba Conferir: conferir um jogo (padrão), histórico de concursos e jogos salvos.
 * O Fechamento é aba própria (#/fechamento); o antigo "&secao=fechamento" cai em Conferir jogo.
 */
export const SECOES_CONFERIR = ['jogo', 'historico', 'jogos'] as const;
export type SecaoConferir = (typeof SECOES_CONFERIR)[number];
export const SECAO_CONFERIR_PADRAO: SecaoConferir = 'jogo';

/** Parâmetro `secao` do hash; ausente ou inválido = Conferir jogo. */
export function secaoConferirDoHash(hash: string): SecaoConferir {
  const m = /[?&]secao=([^&#]*)/.exec(hash);
  const valor = m?.[1] ?? null;
  return SECOES_CONFERIR.find((s) => s === valor) ?? SECAO_CONFERIR_PADRAO;
}

/** Hash da aba Conferir na seção Conferir jogo: "#/conferir?loteria=quina". */
export function hashDoJogo(slug: Slug): string {
  return `${hashDaRota('conferir')}?loteria=${slug}`;
}

/** Hash da aba Conferir na seção Histórico: "#/conferir?loteria=quina&secao=historico". */
export function hashDoHistorico(slug: Slug): string {
  return `${hashDoJogo(slug)}&secao=historico`;
}

/** Hash da aba Conferir na seção Meus jogos: "#/conferir?loteria=quina&secao=jogos". */
export function hashDosJogos(slug: Slug): string {
  return `${hashDoJogo(slug)}&secao=jogos`;
}

/** Hash da aba Fechamento: "#/fechamento?loteria=lotofacil". */
export function hashDoFechamento(slug: Slug): string {
  return `${hashDaRota('fechamento')}?loteria=${slug}`;
}

export function hashDaSecaoConferir(secao: SecaoConferir, slug: Slug): string {
  if (secao === 'historico') return hashDoHistorico(slug);
  if (secao === 'jogos') return hashDosJogos(slug);
  return hashDoJogo(slug);
}

/** Janela padrão das Estatísticas: últimos 50 concursos. */
export const JANELA_ESTATISTICA_PADRAO: JanelaEstatistica = 50;

/** Parâmetro `janela` ("10", "50", "100" ou "total"); ausente ou inválido = `null`. */
export function janelaDoHash(hash: string): JanelaEstatistica | null {
  const m = /[?&]janela=([^&#]*)/.exec(hash);
  const valor = m?.[1] ?? null;
  return JANELAS_ESTATISTICA.find((j) => String(j) === valor) ?? null;
}

/** Hash das Estatísticas: "#/estatisticas?loteria=quina&janela=50". */
export function hashDasEstatisticas(slug: Slug, janela: JanelaEstatistica): string {
  return `${hashDaRota('estatisticas')}?loteria=${slug}&janela=${janela}`;
}

/** Seções da aba Estatísticas: frequência e atraso (padrão; URLs antigas), por evidência e taxa histórica. */
export const SECOES_ESTATISTICAS = ['frequencia', 'evidencia', 'ranking'] as const;
export type SecaoEstatisticas = (typeof SECOES_ESTATISTICAS)[number];
export const SECAO_ESTATISTICAS_PADRAO: SecaoEstatisticas = 'frequencia';

/** Parâmetro `secao` do hash; ausente ou inválido = Frequência e atraso. */
export function secaoEstatisticasDoHash(hash: string): SecaoEstatisticas {
  const m = /[?&]secao=([^&#]*)/.exec(hash);
  const valor = m?.[1] ?? null;
  return SECOES_ESTATISTICAS.find((s) => s === valor) ?? SECAO_ESTATISTICAS_PADRAO;
}

/**
 * Hash das Estatísticas na seção Por evidência: "#/estatisticas?loteria=quina&secao=evidencia",
 * com "&dezena=20" quando o detalhe está aberto. A seção ignora a janela (o motor usa a do
 * perfil), mas ela pode ser carregada na URL ("&janela=100") para a escolha feita em
 * Frequência e atraso sobreviver à ida e volta.
 */
export function hashDaEvidencia(
  slug: Slug,
  dezena: number | null = null,
  janela: JanelaEstatistica | null = null,
): string {
  let url = `${hashDaRota('estatisticas')}?loteria=${slug}&secao=evidencia`;
  if (janela !== null) url += `&janela=${janela}`;
  if (dezena !== null) url += `&dezena=${dezena}`;
  return url;
}

/**
 * Hash das Estatísticas na seção Taxa histórica: "#/estatisticas?loteria=quina&secao=ranking".
 * Como a evidência, ignora a janela mas a carrega na URL para ela sobreviver à ida e volta.
 */
export function hashDoRankingTaxa(slug: Slug, janela: JanelaEstatistica | null = null): string {
  let url = `${hashDaRota('estatisticas')}?loteria=${slug}&secao=ranking`;
  if (janela !== null) url += `&janela=${janela}`;
  return url;
}

/** Hash de uma seção das Estatísticas (a janela só vale para Frequência e atraso, mas é carregada). */
export function hashDaSecaoEstatisticas(
  secao: SecaoEstatisticas,
  slug: Slug,
  janela: JanelaEstatistica,
): string {
  if (secao === 'evidencia') return hashDaEvidencia(slug, null, janela);
  if (secao === 'ranking') return hashDoRankingTaxa(slug, janela);
  return hashDasEstatisticas(slug, janela);
}
