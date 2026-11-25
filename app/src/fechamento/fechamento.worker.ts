// Web Worker do fechamento: roda a geração fora da thread da tela. Cancelar é feito pela
// tela com `terminate()` (um worker ocupado não lê mensagens), então aqui só há o prazo
// e o teto de jogos, que interrompem de forma cooperativa e avisam a tela.
import { gerarFechamento } from './gerador';
import type { MensagemDoWorker, MensagemParaWorker } from './protocolo';
import { ErroFechamento, InterrupcaoFechamento } from './tipos';

const INTERVALO_PROGRESSO_MS = 100;

function enviar(mensagem: MensagemDoWorker): void {
  (self as unknown as { postMessage(m: MensagemDoWorker): void }).postMessage(mensagem);
}

self.onmessage = (evento: MessageEvent<MensagemParaWorker>) => {
  const { pedido, tetoMs, tetoJogos } = evento.data;
  const inicio = performance.now();
  let ultimo = -Infinity;
  try {
    const resultado = gerarFechamento(pedido, {
      tetoJogos,
      deveInterromper: () => (performance.now() - inicio > tetoMs ? 'tempo' : null),
      aoProgredir: (progresso) => {
        const agora = performance.now();
        if (agora - ultimo < INTERVALO_PROGRESSO_MS) return;
        ultimo = agora;
        enviar({ tipo: 'progresso', progresso });
      },
    });
    enviar({ tipo: 'concluido', resultado });
  } catch (e) {
    if (e instanceof InterrupcaoFechamento) {
      enviar({ tipo: 'interrompido', motivo: e.motivo });
    } else if (e instanceof ErroFechamento) {
      enviar({ tipo: 'erro', codigo: e.codigo, mensagem: e.message });
    } else {
      enviar({ tipo: 'erro', codigo: null, mensagem: e instanceof Error ? e.message : String(e) });
    }
  }
};
