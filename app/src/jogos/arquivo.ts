// Arquivo de backup dos jogos (formato próprio do app, não é o contrato de dados):
//
//   { "formato": "forca-loterias-jogos", "versao": 1, "exportadoEm": "...",
//     "jogos": [ { "id", "loteria", "nome", "dezenas", "criadoEm",
//                 "conferidoAte" } ] }
//
// "conferidoAte" (6.4) é opcional: arquivos antigos sem ele seguem válidos (vira `null`,
// sem marca) e apps antigos ignoram o campo; por isso a versão continua 1.
// Campos desconhecidos são ignorados (compatível para a frente dentro da versão 1);
// versão maior que a conhecida é recusada. Importar valida item a item e nunca
// altera nada quando o arquivo como um todo é recusado.
import type { Slug } from '../dados/tipos';
import { chaveDoJogo, gerarId, validarJogoSalvo, type JogoSalvo } from './jogo';
import { MAXIMO_JOGOS_POR_LOTERIA, MAXIMO_JOGOS_TOTAL } from './limites';

export const FORMATO_ARQUIVO = 'forca-loterias-jogos';
export const VERSAO_ARQUIVO = 1;
/**
 * Acima disto o arquivo é recusado antes de ser lido. Medido (indentação de 2 espaços, uma
 * dezena por linha): um backup com o teto cheio e 15 dezenas por jogo da Lotofácil tem cerca de
 * 5,4 MB; no pior caso (20 dezenas, nome de 40 caracteres) uns 7 MB. 16 MB deixa mais que o
 * dobro de folga e ainda barra um arquivo que claramente não é um backup.
 */
export const TAMANHO_MAXIMO_ARQUIVO = 16 * 1024 * 1024;

/**
 * Máximo de jogos num arquivo de backup: a soma dos tetos por loteria, para que Exportar nunca
 * gere um arquivo que Importar recusa. Acima disto o arquivo é recusado (motivo `grande`).
 */
export const MAXIMO_ITENS_ARQUIVO = MAXIMO_JOGOS_TOTAL;

export function serializarJogos(jogos: readonly JogoSalvo[], agora: Date): string {
  const corpo = {
    formato: FORMATO_ARQUIVO,
    versao: VERSAO_ARQUIVO,
    exportadoEm: agora.toISOString(),
    jogos: jogos.map((j) => ({
      id: j.id,
      loteria: j.loteria,
      nome: j.nome,
      dezenas: [...j.dezenas],
      criadoEm: j.criadoEm,
      conferidoAte: j.conferidoAte,
    })),
  };
  return `${JSON.stringify(corpo, null, 2)}\n`;
}

/** Nome do arquivo baixado: jogos-forca-loterias-AAAA-MM-DD.json (data do aparelho, UTC). */
export function nomeDoArquivo(agora: Date): string {
  return `jogos-forca-loterias-${agora.toISOString().slice(0, 10)}.json`;
}

export type MotivoRecusa = 'grande' | 'malformado' | 'formato' | 'versao';

export type LeituraArquivo =
  | { readonly ok: true; readonly itens: readonly unknown[] }
  | { readonly ok: false; readonly motivo: MotivoRecusa };

/** Confere o envelope do arquivo; não valida os jogos (isso é por item). */
export function lerArquivoJogos(texto: string): LeituraArquivo {
  if (texto.length > TAMANHO_MAXIMO_ARQUIVO) return { ok: false, motivo: 'grande' };
  let bruto: unknown;
  try {
    // Com BOM (editores do Windows) o JSON.parse falha; tira antes.
    bruto = JSON.parse(texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto);
  } catch {
    return { ok: false, motivo: 'malformado' };
  }
  if (typeof bruto !== 'object' || bruto === null || Array.isArray(bruto)) {
    return { ok: false, motivo: 'formato' };
  }
  const o = bruto as Record<string, unknown>;
  if (o.formato !== FORMATO_ARQUIVO) return { ok: false, motivo: 'formato' };
  if (typeof o.versao !== 'number' || !Number.isInteger(o.versao) || o.versao < 1) {
    return { ok: false, motivo: 'formato' };
  }
  if (o.versao > VERSAO_ARQUIVO) return { ok: false, motivo: 'versao' };
  if (!Array.isArray(o.jogos)) return { ok: false, motivo: 'formato' };
  // Teto de itens: um arquivo acima disto é recusado inteiro (não é um backup real).
  if (o.jogos.length > MAXIMO_ITENS_ARQUIVO) return { ok: false, motivo: 'grande' };
  return { ok: true, itens: o.jogos as unknown[] };
}

export interface PlanoImportacao {
  /** Jogos a gravar (já com id livre). */
  readonly novos: readonly JogoSalvo[];
  /** Jogos válidos que o aparelho já tinha (mesma loteria e dezenas), ou repetidos no arquivo. */
  readonly ignorados: number;
  /** Itens que não passaram na validação. */
  readonly invalidos: number;
  /**
   * Jogos válidos e novos que NÃO entram porque a loteria deles já chegou ao teto (os primeiros
   * do arquivo entram até encher; o resto fica de fora). Nada do que existe é apagado.
   */
  readonly foraDoTeto: number;
  /** `foraDoTeto` repartido por loteria (só as que estouraram). */
  readonly foraDoTetoPorLoteria: Readonly<Partial<Record<Slug, number>>>;
}

/** Estado do plano de importação: recebe um item por vez e entrega o plano no fim. */
function iniciarPlano(
  existentes: readonly JogoSalvo[],
  novoId: () => string,
  idsOcupados: Iterable<string>,
  maximos: Readonly<Record<Slug, number>>,
): { adicionar: (item: unknown) => void; plano: () => PlanoImportacao } {
  const chaves = new Set(existentes.map(chaveDoJogo));
  const ids = new Set([...existentes.map((j) => j.id), ...idsOcupados]);
  const ocupados: Record<Slug, number> = { lotofacil: 0, megasena: 0, quina: 0, lotomania: 0 };
  for (const j of existentes) ocupados[j.loteria]++;
  const chavesFora = new Set<string>();
  const novos: JogoSalvo[] = [];
  const foraPorLoteria: Partial<Record<Slug, number>> = {};
  let ignorados = 0;
  let invalidos = 0;
  let foraDoTeto = 0;

  function adicionar(item: unknown): void {
    const v = validarJogoSalvo(item);
    if (!v.ok) {
      invalidos++;
      return;
    }
    const chave = chaveDoJogo(v.valor);
    if (chaves.has(chave) || chavesFora.has(chave)) {
      ignorados++;
      return;
    }
    const loteria = v.valor.loteria;
    if (ocupados[loteria] >= maximos[loteria]) {
      chavesFora.add(chave); // um repetido dele no arquivo não conta duas vezes
      foraDoTeto++;
      foraPorLoteria[loteria] = (foraPorLoteria[loteria] ?? 0) + 1;
      return;
    }
    ocupados[loteria]++;
    let id = v.valor.id;
    while (ids.has(id)) id = novoId();
    chaves.add(chave);
    ids.add(id);
    novos.push(id === v.valor.id ? v.valor : { ...v.valor, id });
  }

  return {
    adicionar,
    plano: () => ({
      novos,
      ignorados,
      invalidos,
      foraDoTeto,
      foraDoTetoPorLoteria: foraPorLoteria,
    }),
  };
}

/**
 * Decide o que entra. Idêntico (loteria + dezenas) a um jogo existente ou a um item
 * anterior do arquivo é ignorado. Se o id do arquivo já existe com outro conteúdo, o
 * jogo entra com id novo (nunca sobrescreve um jogo do aparelho). `idsOcupados` são
 * todos os ids que existem no armazenamento, inclusive de registros inválidos que a
 * lista não mostra: um `put` com esse id os sobrescreveria. Cada loteria respeita o seu
 * teto (`maximos`): o que não cabe fica de fora e é contado em `foraDoTeto`.
 */
export function planejarImportacao(
  existentes: readonly JogoSalvo[],
  itens: readonly unknown[],
  novoId: () => string = gerarId,
  idsOcupados: Iterable<string> = [],
  maximos: Readonly<Record<Slug, number>> = MAXIMO_JOGOS_POR_LOTERIA,
): PlanoImportacao {
  const estado = iniciarPlano(existentes, novoId, idsOcupados, maximos);
  for (const item of itens) estado.adicionar(item);
  return estado.plano();
}

/**
 * O mesmo plano de `planejarImportacao`, item a item, chamando `ceder` entre eles: com milhares
 * de itens o laço devolve a vez à tela de tempos em tempos (o resultado é idêntico).
 */
export async function planejarImportacaoGradual(
  existentes: readonly JogoSalvo[],
  itens: readonly unknown[],
  ceder: () => Promise<void>,
  novoId: () => string = gerarId,
  idsOcupados: Iterable<string> = [],
  maximos: Readonly<Record<Slug, number>> = MAXIMO_JOGOS_POR_LOTERIA,
): Promise<PlanoImportacao> {
  const estado = iniciarPlano(existentes, novoId, idsOcupados, maximos);
  for (const item of itens) {
    estado.adicionar(item);
    await ceder();
  }
  return estado.plano();
}
