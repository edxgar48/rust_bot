// Execução do fechamento fora da thread da tela (9.2). API para a tela (9.3):
//
//   const saida = await executarFechamento(pedido, { sinal, aoProgredir });
//
// `saida.estado` é 'concluido' (traz o resultado completo e verificado), 'cancelado' ou
// 'teto' (tempo ou nº de jogos estourado, com aviso pronto). Interrupção nunca devolve
// resultado parcial: o tipo não tem onde carregá-lo. Pedido inválido rejeita a promessa
// com `ErroFechamento`; falha inesperada rejeita com `Error`.
//
// Cancelar = `AbortController.abort()`. Com Worker, o worker é encerrado na hora (ele não
// lê mensagens enquanto calcula). Sem Worker (fallback), o cálculo roda na thread da tela
// e só é interrompido nos pontos de controle do gerador: o teto de tempo vale, mas o
// cancelamento só funciona se partir de dentro de `aoProgredir` ou se o sinal já vier
// cancelado.
import { textos } from '../lib/textos';
import { gerarFechamento } from './gerador';
import type { MensagemDoWorker, MensagemParaWorker } from './protocolo';
import {
  ErroFechamento,
  InterrupcaoFechamento,
  type MotivoInterrupcao,
  type PedidoFechamento,
  type ProgressoFechamento,
  type ResultadoFechamento,
} from './tipos';

/**
 * Teto de tempo (ms). N = 21 leva ~1 a 5 s neste PC (ver PROGRESSO 9.1/9.2); celular
 * modesto costuma ser 3 a 6 vezes mais lento, então 30 s dá folga sem deixar a pessoa
 * esperando sem fim.
 */
export const TETO_TEMPO_MS = 30_000;
/** Teto de jogos: o pior caso conhecido (N = 21, G = 14) tem 1.423; passar disso é anormal. */
export const TETO_JOGOS = 5_000;
/** Folga antes de o vigia da tela encerrar à força um worker que não respondeu ao prazo. */
export const MARGEM_VIGIA_MS = 3_000;

export type SaidaFechamento =
  | { readonly estado: 'concluido'; readonly resultado: ResultadoFechamento }
  | { readonly estado: 'cancelado'; readonly aviso: string }
  | { readonly estado: 'teto'; readonly motivo: 'tempo' | 'jogos'; readonly aviso: string };

/** O mínimo que o serviço usa de um `Worker`; permite um duplo nos testes. */
export interface WorkerFechamento {
  onmessage: ((evento: { data: unknown }) => void) | null;
  onerror: ((evento: unknown) => void) | null;
  postMessage(mensagem: MensagemParaWorker): void;
  terminate(): void;
}

export interface OpcoesExecucao {
  readonly sinal?: AbortSignal;
  readonly aoProgredir?: (progresso: ProgressoFechamento) => void;
  readonly tetoTempoMs?: number;
  readonly tetoJogos?: number;
  /** Cria o worker; devolver `null` (ou lançar) usa o fallback na thread da tela. */
  readonly criarWorker?: () => WorkerFechamento | null;
  /** Relógio em ms; trocável nos testes do fallback. */
  readonly agora?: () => number;
}

function criarWorkerPadrao(): WorkerFechamento | null {
  if (typeof Worker === 'undefined') return null;
  return new Worker(new URL('./fechamento.worker.ts', import.meta.url), {
    type: 'module',
  }) as unknown as WorkerFechamento;
}

const cancelado = (): SaidaFechamento => ({
  estado: 'cancelado',
  aviso: textos.fechamento.execucao.cancelado,
});

function teto(motivo: MotivoInterrupcao, tetoTempoMs: number, tetoJogos: number): SaidaFechamento {
  if (motivo === 'cancelado') return cancelado();
  return motivo === 'tempo'
    ? {
        estado: 'teto',
        motivo,
        aviso: textos.fechamento.execucao.tetoTempo(Math.round(tetoTempoMs / 1000)),
      }
    : { estado: 'teto', motivo, aviso: textos.fechamento.execucao.tetoJogos(tetoJogos) };
}

function executarNaThread(
  pedido: PedidoFechamento,
  o: OpcoesExecucao,
  tetoTempoMs: number,
  tetoJogos: number,
): Promise<SaidaFechamento> {
  const agora = o.agora ?? (() => performance.now());
  return new Promise((resolver, rejeitar) => {
    // Adia um ciclo para a tela pintar o estado "calculando" antes de ocupar a thread.
    setTimeout(() => {
      const inicio = agora();
      try {
        const resultado = gerarFechamento(pedido, {
          tetoJogos,
          aoProgredir: o.aoProgredir,
          deveInterromper: () =>
            o.sinal?.aborted === true
              ? 'cancelado'
              : agora() - inicio > tetoTempoMs
                ? 'tempo'
                : null,
        });
        resolver({ estado: 'concluido', resultado });
      } catch (e) {
        if (e instanceof InterrupcaoFechamento) resolver(teto(e.motivo, tetoTempoMs, tetoJogos));
        else rejeitar(e);
      }
    }, 0);
  });
}

export function executarFechamento(
  pedido: PedidoFechamento,
  opcoes: OpcoesExecucao = {},
): Promise<SaidaFechamento> {
  const tetoTempoMs = opcoes.tetoTempoMs ?? TETO_TEMPO_MS;
  const tetoJogos = opcoes.tetoJogos ?? TETO_JOGOS;
  const sinal = opcoes.sinal;
  if (sinal?.aborted === true) return Promise.resolve(cancelado());

  let worker: WorkerFechamento | null = null;
  try {
    worker = (opcoes.criarWorker ?? criarWorkerPadrao)();
  } catch {
    worker = null;
  }
  if (worker === null) return executarNaThread(pedido, opcoes, tetoTempoMs, tetoJogos);

  const w = worker;
  return new Promise<SaidaFechamento>((resolver, rejeitar) => {
    let terminou = false;
    let recebeuMensagem = false;

    const encerrar = (): void => {
      terminou = true;
      clearTimeout(vigia);
      sinal?.removeEventListener('abort', aoCancelar);
      w.onmessage = null;
      w.onerror = null;
      w.terminate();
    };
    const finalizar = (saida: SaidaFechamento): void => {
      if (terminou) return;
      encerrar();
      resolver(saida);
    };
    const falhar = (erro: Error): void => {
      if (terminou) return;
      encerrar();
      rejeitar(erro);
    };
    function aoCancelar(): void {
      finalizar(cancelado());
    }

    sinal?.addEventListener('abort', aoCancelar);
    const vigia = setTimeout(
      () => finalizar(teto('tempo', tetoTempoMs, tetoJogos)),
      tetoTempoMs + MARGEM_VIGIA_MS,
    );

    w.onmessage = (evento) => {
      if (terminou) return;
      recebeuMensagem = true;
      const m = evento.data as MensagemDoWorker;
      if (m.tipo === 'progresso') {
        opcoes.aoProgredir?.(m.progresso);
      } else if (m.tipo === 'concluido') {
        finalizar({ estado: 'concluido', resultado: m.resultado });
      } else if (m.tipo === 'interrompido') {
        finalizar(teto(m.motivo, tetoTempoMs, tetoJogos));
      } else if (m.tipo === 'erro') {
        falhar(
          m.codigo === null ? new Error(m.mensagem) : new ErroFechamento(m.codigo, m.mensagem),
        );
      }
    };
    w.onerror = () => {
      if (terminou) return;
      if (recebeuMensagem) {
        falhar(new Error(textos.fechamento.execucao.falhou));
        return;
      }
      // O worker nem chegou a rodar (ex.: navegador sem worker de módulo): usa o fallback.
      encerrar();
      executarNaThread(pedido, opcoes, tetoTempoMs, tetoJogos).then(resolver, rejeitar);
    };

    w.postMessage({ tipo: 'gerar', pedido, tetoMs: tetoTempoMs, tetoJogos });
  });
}
