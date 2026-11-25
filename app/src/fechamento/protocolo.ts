// Mensagens trocadas entre a tela (execucao.ts) e o Web Worker (fechamento.worker.ts).
// Só dados simples (clonáveis); o resultado completo só viaja na mensagem 'concluido'.
import type {
  CodigoErroFechamento,
  MotivoInterrupcao,
  PedidoFechamento,
  ProgressoFechamento,
  ResultadoFechamento,
} from './tipos';

export interface MensagemParaWorker {
  readonly tipo: 'gerar';
  readonly pedido: PedidoFechamento;
  /** O worker também se interrompe sozinho neste prazo; a tela tem um vigia próprio. */
  readonly tetoMs: number;
  readonly tetoJogos: number;
}

export type MensagemDoWorker =
  | { readonly tipo: 'progresso'; readonly progresso: ProgressoFechamento }
  | { readonly tipo: 'concluido'; readonly resultado: ResultadoFechamento }
  | { readonly tipo: 'interrompido'; readonly motivo: MotivoInterrupcao }
  | {
      readonly tipo: 'erro';
      readonly codigo: CodigoErroFechamento | null;
      readonly mensagem: string;
    };
