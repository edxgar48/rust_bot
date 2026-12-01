// Operações dos jogos salvos que juntam as regras puras e o repositório: salvar sem
// duplicar, exportar e importar. As telas só chamam estas funções.
import type { Slug } from '../dados/tipos';
import { cederVez, criarCedente } from '../lib/cooperativo';
import {
  lerArquivoJogos,
  nomeDoArquivo,
  planejarImportacaoGradual,
  serializarJogos,
  type MotivoRecusa,
  type PlanoImportacao,
} from './arquivo';
import {
  chaveDoJogo,
  criarJogo,
  gerarId,
  validarDezenas,
  validarNome,
  type EntradaJogo,
  type JogoSalvo,
  type MotivoInvalido,
} from './jogo';
import { maximoDaLoteria } from './limites';
import type { RepositorioJogos } from './repositorio';

export type ResultadoSalvar =
  | {
      readonly tipo: 'salvo';
      readonly jogo: JogoSalvo;
      /** `true` se não havia nenhum jogo antes (momento de pedir armazenamento persistente). */
      readonly primeiro: boolean;
    }
  | { readonly tipo: 'duplicado'; readonly existente: JogoSalvo }
  /** A loteria já guarda o máximo de jogos (`maximo`): nada foi gravado. */
  | { readonly tipo: 'cheio'; readonly maximo: number }
  | { readonly tipo: 'invalido'; readonly motivo: MotivoInvalido };

export async function salvarJogo(
  repo: RepositorioJogos,
  entrada: EntradaJogo,
  agora: Date = new Date(),
  novoId: () => string = gerarId,
): Promise<ResultadoSalvar> {
  const criado = criarJogo(entrada, novoId(), agora);
  if (!criado.ok) return { tipo: 'invalido', motivo: criado.motivo };
  // Só os jogos da MESMA loteria importam: duplicata e teto são por loteria.
  const daLoteria = await repo.listar(criado.valor.loteria);
  const chave = chaveDoJogo(criado.valor);
  const repetido = daLoteria.find((j) => chaveDoJogo(j) === chave);
  if (repetido) return { tipo: 'duplicado', existente: repetido };
  const maximo = maximoDaLoteria(criado.valor.loteria);
  if (daLoteria.length >= maximo) return { tipo: 'cheio', maximo };
  const primeiro = (await repo.listarIds()).length === 0;
  await repo.gravar([criado.valor]);
  return { tipo: 'salvo', jogo: criado.valor, primeiro };
}

/** Um jogo de um lote: dezenas e nome já decididos por quem chama. */
export interface EntradaLote {
  readonly dezenas: readonly number[];
  readonly nome: string | null;
}

export interface PlanoLote {
  /** Jogos válidos já guardados hoje DESTA loteria (o teto é por loteria). */
  readonly guardados: number;
  /** Teto de jogos desta loteria. */
  readonly maximo: number;
  /** Jogos guardados no aparelho em todas as loterias (0 = primeiro jogo salvo). */
  readonly guardadosEmTodas: number;
  /** Quantos jogos ainda cabem no teto desta loteria. */
  readonly cabem: number;
  /** Itens do lote que são jogos novos: válidos e diferentes dos guardados e entre si. */
  readonly novos: readonly EntradaLote[];
  /** Itens válidos que já estavam guardados (ou repetidos no próprio lote): não são gravados. */
  readonly jaSalvos: number;
  /** Itens que não passam na validação do jogo: não são gravados. */
  readonly invalidos: number;
  /** Quantos novos cabem: `min(novos, cabem)`. */
  readonly gravaveis: number;
  /** Novos que NÃO cabem no teto (`novos - gravaveis`). */
  readonly sobram: number;
}

/** Conta o que um lote faria, sem gravar nada. Os `novos` mantêm a ordem recebida. */
export async function planejarLote(
  repo: RepositorioJogos,
  loteria: Slug,
  entradas: readonly EntradaLote[],
  maximo: number = maximoDaLoteria(loteria),
): Promise<PlanoLote> {
  const existentes = await repo.listar(loteria);
  const chaves = new Set(existentes.map(chaveDoJogo));
  const novos: EntradaLote[] = [];
  let jaSalvos = 0;
  let invalidos = 0;
  const ceder = criarCedente(); // milhares de jogos: cede a vez à tela de tempos em tempos
  for (const entrada of entradas) {
    await ceder();
    const dezenas = validarDezenas(loteria, entrada.dezenas);
    if (!dezenas.ok || !validarNome(entrada.nome).ok) {
      invalidos++;
      continue;
    }
    const chave = chaveDoJogo({ loteria, dezenas: dezenas.valor });
    if (chaves.has(chave)) {
      jaSalvos++;
      continue;
    }
    chaves.add(chave);
    novos.push(entrada);
  }
  const cabem = Math.max(0, maximo - existentes.length);
  const gravaveis = Math.min(novos.length, cabem);
  return {
    guardados: existentes.length,
    maximo,
    guardadosEmTodas: (await repo.listarIds()).length,
    cabem,
    novos,
    jaSalvos,
    invalidos,
    gravaveis,
    sobram: novos.length - gravaveis,
  };
}

export type ResultadoLote =
  | {
      readonly tipo: 'salvo';
      readonly gravados: number;
      readonly jaSalvos: number;
      /** Novos que não couberam (só é maior que 0 se `aceitarParcial` foi pedido). */
      readonly sobraram: number;
      readonly primeiro: boolean;
      /** Nomes do primeiro e do último jogo gravado (`null` se nada foi gravado ou sem nome). */
      readonly primeiroNome: string | null;
      readonly ultimoNome: string | null;
    }
  | { readonly tipo: 'excede'; readonly plano: PlanoLote };

export interface OpcoesLote {
  /** Grava só os que cabem no teto da loteria. Sem isto, lote que não cabe inteiro não grava NADA. */
  readonly aceitarParcial?: boolean;
  readonly conferidoAte?: number | null;
  readonly agora?: Date;
  readonly novoId?: () => string;
  readonly maximo?: number;
}

/**
 * Salva um lote de jogos novos de uma vez (tudo ou nada: uma única gravação). O plano é refeito
 * no momento de gravar; se os novos não cabem no teto e `aceitarParcial` não foi pedido, devolve
 * `excede` sem tocar no repositório: nunca grava parte do lote em silêncio. Jogos já guardados
 * são pulados. O primeiro do lote fica como o mais recente (a lista de Meus jogos mostra os mais
 * novos primeiro), então a lista aparece na ordem #1, #2, #3...
 */
export async function salvarLote(
  repo: RepositorioJogos,
  loteria: Slug,
  entradas: readonly EntradaLote[],
  opcoes: OpcoesLote = {},
): Promise<ResultadoLote> {
  const { aceitarParcial = false, conferidoAte = null, agora = new Date() } = opcoes;
  const novoId = opcoes.novoId ?? gerarId;
  const plano = await planejarLote(repo, loteria, entradas, opcoes.maximo);
  if (plano.sobram > 0 && !aceitarParcial) return { tipo: 'excede', plano };
  const lote = plano.novos.slice(0, plano.gravaveis);
  const jogos: JogoSalvo[] = [];
  const ceder = criarCedente();
  for (const [i, entrada] of lote.entries()) {
    await ceder();
    // Um instante distinto por jogo (1 ms de diferença) para a ordem da lista ser estável.
    const instante = new Date(agora.getTime() + (lote.length - 1 - i));
    const criado = criarJogo({ loteria, ...entrada, conferidoAte }, novoId(), instante);
    if (criado.ok) jogos.push(criado.valor);
  }
  if (jogos.length > 0) await repo.gravar(jogos);
  return {
    tipo: 'salvo',
    gravados: jogos.length,
    jaSalvos: plano.jaSalvos,
    sobraram: plano.sobram,
    primeiro: plano.guardadosEmTodas === 0 && jogos.length > 0,
    primeiroNome: jogos[0]?.nome ?? null,
    ultimoNome: jogos[jogos.length - 1]?.nome ?? null,
  };
}

/**
 * "Marcar como visto": o jogo passa a valer como conferido até `concurso`. Só avança
 * (nunca volta a marca) e devolve `null` se o jogo não existe mais.
 */
export async function marcarComoVisto(
  repo: RepositorioJogos,
  id: string,
  concurso: number,
): Promise<JogoSalvo | null> {
  // Leitura e gravação no mesmo passo do repositório: uma renomeação concorrente não é desfeita.
  const [novo] = await repo.avancarMarcas(new Map([[id, concurso]]));
  return novo ?? null;
}

/**
 * "Apagar todos os jogos desta loteria": só os dela, em uma transação (tudo ou nada). Sem desfazer
 * (decisão de 2026-12-01): quem protege é a confirmação com a contagem e o "Exportar antes".
 * Devolve quantos jogos foram apagados; falha de gravação lança e nada é apagado.
 */
export async function apagarJogosDaLoteria(repo: RepositorioJogos, loteria: Slug): Promise<number> {
  return await repo.apagarDaLoteria(loteria);
}

export interface ArquivoExportado {
  readonly nome: string;
  readonly conteudo: string;
  readonly quantidade: number;
}

/** Todos os jogos de todas as loterias, como arquivo de backup. */
export async function exportarJogos(
  repo: RepositorioJogos,
  agora: Date = new Date(),
): Promise<ArquivoExportado> {
  const jogos = await repo.listar();
  // Com milhares de jogos, ler, serializar e baixar não ficam numa tarefa só (a tela respira entre eles).
  await cederVez();
  const conteudo = serializarJogos(jogos, agora);
  await cederVez();
  return { nome: nomeDoArquivo(agora), conteudo, quantidade: jogos.length };
}

export type ResultadoImportacao =
  | { readonly tipo: 'recusado'; readonly motivo: MotivoRecusa }
  | {
      readonly tipo: 'importado';
      readonly entraram: number;
      readonly ignorados: number;
      readonly invalidos: number;
      /** Válidos e novos que não couberam no teto da loteria (não entram; nada é apagado). */
      readonly foraDoTeto: number;
      readonly foraDoTetoPorLoteria: PlanoImportacao['foraDoTetoPorLoteria'];
    };

/**
 * Importa o texto de um arquivo de backup. Arquivo malformado, de outro formato ou de
 * versão desconhecida é recusado sem tocar no repositório; itens ruins dentro de um
 * arquivo bom são só contados.
 */
export async function importarJogos(
  repo: RepositorioJogos,
  texto: string,
  novoId: () => string = gerarId,
): Promise<ResultadoImportacao> {
  const leitura = lerArquivoJogos(texto);
  if (!leitura.ok) return { tipo: 'recusado', motivo: leitura.motivo };
  const plano = await planejarImportacaoGradual(
    await repo.listar(),
    leitura.itens,
    criarCedente(),
    novoId,
    await repo.listarIds(),
  );
  await repo.gravar(plano.novos);
  return {
    tipo: 'importado',
    entraram: plano.novos.length,
    ignorados: plano.ignorados,
    invalidos: plano.invalidos,
    foraDoTeto: plano.foraDoTeto,
    foraDoTetoPorLoteria: plano.foraDoTetoPorLoteria,
  };
}

/**
 * Pede ao navegador que não apague os dados do site sem avisar (best-effort).
 * Devolve `true` (concedido), `false` (negado) ou `null` (sem suporte ou erro).
 * Nunca lança e nunca bloqueia a gravação.
 */
export async function pedirArmazenamentoPersistente(
  armazenamento: Pick<StorageManager, 'persist' | 'persisted'> | undefined = globalThis.navigator
    ?.storage,
): Promise<boolean | null> {
  try {
    if (!armazenamento || typeof armazenamento.persist !== 'function') return null;
    if (typeof armazenamento.persisted === 'function' && (await armazenamento.persisted())) {
      return true;
    }
    return await armazenamento.persist();
  } catch {
    return null;
  }
}
