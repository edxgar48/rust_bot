import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ErroFechamento,
  InterrupcaoFechamento,
  executarFechamento,
  gerarFechamento,
  type PedidoFechamento,
  type ProgressoFechamento,
} from './index';
import type { WorkerFechamento } from './execucao';
import type { MensagemDoWorker, MensagemParaWorker } from './protocolo';
import { textos } from '../lib/textos';

const faixa = (de: number, ate: number): number[] =>
  Array.from({ length: ate - de + 1 }, (_, i) => de + i);
const pedido = (n: number, g: number): PedidoFechamento => ({
  universo: faixa(1, n),
  cobertura: g,
});

afterEach(() => {
  vi.useRealTimers();
});

describe('gerador: sinalização cooperativa', () => {
  it('callbacks não mudam o resultado determinístico', () => {
    const base = gerarFechamento(pedido(19, 13));
    const eventos: ProgressoFechamento[] = [];
    const com = gerarFechamento(pedido(19, 13), {
      aoProgredir: (p) => eventos.push(p),
      deveInterromper: () => null,
      tetoJogos: 100000,
    });
    expect(com).toEqual(base);
    expect(eventos.length).toBeGreaterThan(0);
    expect(eventos[0]?.etapa).toBe('preparando');
    expect(eventos.at(-1)?.etapa).toBe('verificando');
    for (const e of eventos) {
      expect(e.fracao).toBeGreaterThanOrEqual(0);
      expect(e.fracao).toBeLessThanOrEqual(1);
    }
  });

  it('interrompe pelo motivo devolvido e não devolve resultado', () => {
    expect(() => gerarFechamento(pedido(18, 13), { deveInterromper: () => 'cancelado' })).toThrow(
      InterrupcaoFechamento,
    );
    try {
      gerarFechamento(pedido(18, 13), { deveInterromper: () => 'tempo' });
      expect.unreachable();
    } catch (e) {
      expect((e as InterrupcaoFechamento).motivo).toBe('tempo');
    }
  });

  it('interrompe pelo teto de jogos', () => {
    try {
      gerarFechamento(pedido(18, 14), { tetoJogos: 2 });
      expect.unreachable();
    } catch (e) {
      expect((e as InterrupcaoFechamento).motivo).toBe('jogos');
    }
  });

  it('pedido inválido continua lançando ErroFechamento', () => {
    expect(() => gerarFechamento(pedido(10, 13), { deveInterromper: () => null })).toThrow(
      ErroFechamento,
    );
  });
});

describe('executarFechamento: fallback sem Worker', () => {
  const semWorker = { criarWorker: () => null };

  it('conclui igual ao gerador direto', async () => {
    const saida = await executarFechamento(pedido(17, 13), semWorker);
    expect(saida.estado).toBe('concluido');
    if (saida.estado === 'concluido') {
      expect(saida.resultado).toEqual(gerarFechamento(pedido(17, 13)));
    }
  });

  it('sinal já cancelado: nem começa', async () => {
    const c = new AbortController();
    c.abort();
    const saida = await executarFechamento(pedido(17, 13), { ...semWorker, sinal: c.signal });
    expect(saida).toEqual({ estado: 'cancelado', aviso: textos.fechamento.execucao.cancelado });
  });

  it('cancelar de dentro do progresso interrompe sem resultado', async () => {
    const c = new AbortController();
    const saida = await executarFechamento(pedido(18, 13), {
      ...semWorker,
      sinal: c.signal,
      aoProgredir: () => c.abort(),
    });
    expect(saida.estado).toBe('cancelado');
    expect('resultado' in saida).toBe(false);
  });

  it('estourar o tempo avisa e não traz resultado', async () => {
    let t = 0;
    const saida = await executarFechamento(pedido(19, 13), {
      ...semWorker,
      tetoTempoMs: 2000,
      agora: () => (t += 1000),
    });
    expect(saida.estado).toBe('teto');
    if (saida.estado === 'teto') {
      expect(saida.motivo).toBe('tempo');
      expect(saida.aviso).toBe(textos.fechamento.execucao.tetoTempo(2));
    }
    expect('resultado' in saida).toBe(false);
  });

  it('estourar o teto de jogos avisa', async () => {
    const saida = await executarFechamento(pedido(18, 14), { ...semWorker, tetoJogos: 2 });
    expect(saida.estado).toBe('teto');
    if (saida.estado === 'teto') expect(saida.motivo).toBe('jogos');
  });

  it('pedido inválido rejeita com ErroFechamento', async () => {
    await expect(executarFechamento(pedido(10, 13), semWorker)).rejects.toBeInstanceOf(
      ErroFechamento,
    );
  });

  it('criarWorker que lança cai no fallback', async () => {
    const saida = await executarFechamento(pedido(16, 14), {
      criarWorker: () => {
        throw new Error('sem worker');
      },
    });
    expect(saida.estado).toBe('concluido');
  });
});

class WorkerFalso implements WorkerFechamento {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  enviadas: MensagemParaWorker[] = [];
  encerrado = false;
  postMessage(m: MensagemParaWorker): void {
    this.enviadas.push(m);
  }
  terminate(): void {
    this.encerrado = true;
  }
  emitir(m: MensagemDoWorker): void {
    this.onmessage?.({ data: m });
  }
}

describe('executarFechamento: com Worker', () => {
  it('envia o pedido com os tetos, repassa progresso e devolve o resultado', async () => {
    const w = new WorkerFalso();
    const progressos: ProgressoFechamento[] = [];
    const p = executarFechamento(pedido(16, 14), {
      criarWorker: () => w,
      aoProgredir: (x) => progressos.push(x),
    });
    expect(w.enviadas).toHaveLength(1);
    expect(w.enviadas[0]).toMatchObject({ tipo: 'gerar', tetoMs: 30000, tetoJogos: 5000 });
    const progresso: ProgressoFechamento = { etapa: 'selecionando', fracao: 0.5, jogos: 3 };
    w.emitir({ tipo: 'progresso', progresso });
    const resultado = gerarFechamento(pedido(16, 14));
    w.emitir({ tipo: 'concluido', resultado });
    const saida = await p;
    expect(progressos).toEqual([progresso]);
    expect(saida).toEqual({ estado: 'concluido', resultado });
    expect(w.encerrado).toBe(true);
  });

  it('cancelar encerra o worker e devolve estado cancelado', async () => {
    const w = new WorkerFalso();
    const c = new AbortController();
    const p = executarFechamento(pedido(21, 13), { criarWorker: () => w, sinal: c.signal });
    c.abort();
    const saida = await p;
    expect(saida.estado).toBe('cancelado');
    expect(w.encerrado).toBe(true);
    expect(w.onmessage).toBeNull();
  });

  it('sinal já cancelado não cria worker', async () => {
    const c = new AbortController();
    c.abort();
    const criar = vi.fn(() => new WorkerFalso());
    const saida = await executarFechamento(pedido(21, 13), { criarWorker: criar, sinal: c.signal });
    expect(saida.estado).toBe('cancelado');
    expect(criar).not.toHaveBeenCalled();
  });

  it('interrupção do worker vira aviso de teto, sem resultado', async () => {
    const w = new WorkerFalso();
    const p = executarFechamento(pedido(21, 13), { criarWorker: () => w });
    w.emitir({ tipo: 'interrompido', motivo: 'jogos' });
    const saida = await p;
    expect(saida).toEqual({
      estado: 'teto',
      motivo: 'jogos',
      aviso: textos.fechamento.execucao.tetoJogos(5000),
    });
  });

  it('vigia encerra worker que não responde ao prazo', async () => {
    vi.useFakeTimers();
    const w = new WorkerFalso();
    const p = executarFechamento(pedido(21, 13), { criarWorker: () => w, tetoTempoMs: 1000 });
    await vi.advanceTimersByTimeAsync(3999);
    expect(w.encerrado).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    const saida = await p;
    expect(saida).toMatchObject({ estado: 'teto', motivo: 'tempo' });
    expect(w.encerrado).toBe(true);
  });

  it('erro do worker preserva o código de ErroFechamento', async () => {
    const w = new WorkerFalso();
    const p = executarFechamento(pedido(21, 13), { criarWorker: () => w });
    w.emitir({ tipo: 'erro', codigo: 'universo', mensagem: 'x' });
    const erro = await p.catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroFechamento);
    expect((erro as ErroFechamento).codigo).toBe('universo');
  });

  it('worker que falha ao carregar cai no fallback; depois de rodar, rejeita', async () => {
    const w1 = new WorkerFalso();
    const p1 = executarFechamento(pedido(16, 14), { criarWorker: () => w1 });
    w1.onerror?.({});
    expect((await p1).estado).toBe('concluido');
    expect(w1.encerrado).toBe(true);

    const w2 = new WorkerFalso();
    const p2 = executarFechamento(pedido(16, 14), { criarWorker: () => w2 });
    w2.emitir({ tipo: 'progresso', progresso: { etapa: 'preparando', fracao: 0, jogos: 0 } });
    w2.onerror?.({});
    await expect(p2).rejects.toThrow(textos.fechamento.execucao.falhou);
  });
});

describe('fechamento.worker: tratamento da mensagem', () => {
  async function rodar(mensagem: MensagemParaWorker): Promise<MensagemDoWorker[]> {
    const enviadas: MensagemDoWorker[] = [];
    const espia = vi.spyOn(self, 'postMessage').mockImplementation(((m: MensagemDoWorker) => {
      enviadas.push(m);
    }) as never);
    await import('./fechamento.worker');
    (self as unknown as { onmessage: (e: { data: MensagemParaWorker }) => void }).onmessage({
      data: mensagem,
    });
    espia.mockRestore();
    return enviadas;
  }
  const msg = (n: number, g: number, tetoMs: number, tetoJogos: number): MensagemParaWorker => ({
    tipo: 'gerar',
    pedido: pedido(n, g),
    tetoMs,
    tetoJogos,
  });

  it('conclui, interrompe por teto de jogos/tempo e reporta erro de pedido', async () => {
    expect((await rodar(msg(16, 14, 30000, 5000))).at(-1)?.tipo).toBe('concluido');
    expect((await rodar(msg(18, 14, 30000, 2))).at(-1)).toEqual({
      tipo: 'interrompido',
      motivo: 'jogos',
    });
    expect((await rodar(msg(18, 13, -1, 5000))).at(-1)).toEqual({
      tipo: 'interrompido',
      motivo: 'tempo',
    });
    expect((await rodar(msg(10, 13, 30000, 5000))).at(-1)).toMatchObject({
      tipo: 'erro',
      codigo: 'universo',
    });
  });
});
