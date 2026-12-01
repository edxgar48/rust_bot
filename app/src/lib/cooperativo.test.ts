// Ponto de cessão dos laços longos: só cede quando o orçamento de tempo acaba.
import { describe, expect, it, vi } from 'vitest';
import { cederVez, criarCedente, ORCAMENTO_FATIA_MS } from './cooperativo';

describe('criarCedente', () => {
  it('não cede enquanto o orçamento não acabou e cede (uma vez) quando acaba', async () => {
    let t = 0;
    const esperar = vi.fn(async () => undefined);
    const ceder = criarCedente(20, () => t, esperar);
    t = 19;
    await ceder();
    expect(esperar).not.toHaveBeenCalled();
    t = 20;
    await ceder();
    expect(esperar).toHaveBeenCalledTimes(1);
    // Recomeça a contar depois de ceder.
    t = 39;
    await ceder();
    expect(esperar).toHaveBeenCalledTimes(1);
    t = 40;
    await ceder();
    expect(esperar).toHaveBeenCalledTimes(2);
  });

  it('um laço longo cede várias vezes e termina com o mesmo resultado', async () => {
    let t = 0;
    const esperar = vi.fn(async () => undefined);
    const ceder = criarCedente(10, () => t, esperar);
    let soma = 0;
    for (let i = 1; i <= 100; i++) {
      soma += i;
      t += 1; // cada item "custa" 1 ms
      await ceder();
    }
    expect(soma).toBe(5050);
    expect(esperar).toHaveBeenCalledTimes(10);
  });

  it('o orçamento padrão é curto (bem abaixo dos 200 ms de uma interação)', () => {
    expect(ORCAMENTO_FATIA_MS).toBeLessThanOrEqual(50);
  });

  it('cederVez devolve o controle a quem estava esperando na fila de tarefas', async () => {
    const ordem: string[] = [];
    setTimeout(() => ordem.push('timer'), 0);
    await cederVez();
    ordem.push('depois');
    expect(ordem).toEqual(['timer', 'depois']);
  });
});
