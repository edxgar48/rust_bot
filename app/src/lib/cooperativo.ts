// Trabalho em fatias: laços longos (milhares de jogos) cedem a vez ao navegador de tempos em
// tempos, para a tela continuar respondendo a toques e a rolagem. Nada aqui muda o resultado de
// um cálculo; só quando ele roda.

/** Quanto um laço pode ocupar o fio antes de ceder a vez (ms de relógio, já com o aparelho lento). */
export const ORCAMENTO_FATIA_MS = 40;

/** Devolve o controle ao navegador (renderização, toques) e continua em seguida. */
export const cederVez = (): Promise<void> => new Promise((ok) => setTimeout(ok, 0));

/**
 * Cria o "ponto de cessão" de um laço: chame-o a cada item (`await ceder()`); ele só cede a vez de
 * fato quando já passou o orçamento desde a última cessão, então o custo por item é uma leitura
 * do relógio. O relógio e a espera são injetáveis para teste.
 */
export function criarCedente(
  orcamentoMs: number = ORCAMENTO_FATIA_MS,
  agora: () => number = () => performance.now(),
  esperar: () => Promise<void> = cederVez,
): () => Promise<void> {
  let inicio = agora();
  return async () => {
    if (agora() - inicio < orcamentoMs) return;
    await esperar();
    inicio = agora();
  };
}
