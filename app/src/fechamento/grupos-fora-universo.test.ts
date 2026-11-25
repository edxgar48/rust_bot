// Grupos com dezenas fora do universo (decisão do usuário 2026-11-25): junto, limitado e faixa só
// contam as dezenas de dentro; a fixa de fora é erro. A conferência dos jogos é independente do
// gerador (contagem direta) e o verificador confirma a cobertura por enumeração.
import { describe, expect, it } from 'vitest';
import {
  ErroFechamento,
  gerarFechamento,
  jogosForaDasFaixas,
  verificarCobertura,
  type PedidoFechamento,
} from './index';

const faixa = (de: number, ate: number): number[] =>
  Array.from({ length: ate - de + 1 }, (_, i) => de + i);
const UNIVERSO = faixa(1, 17); // C(17,15) = 136 sorteios possíveis
const pedido = (restricoes: PedidoFechamento['restricoes'], cobertura = 12): PedidoFechamento => ({
  universo: UNIVERSO,
  cobertura,
  restricoes,
});
const quantos = (jogo: readonly number[], grupo: readonly number[]): number =>
  jogo.filter((d) => grupo.includes(d)).length;

describe('grupos com dezenas fora do universo', () => {
  it('limitado: só as dezenas de dentro contam, e o gerador e o verificador conferem', () => {
    const grupo = [1, 2, 3, 4, 22, 23, 24]; // 4 dentro, 3 fora
    const r = gerarFechamento(pedido({ limitados: [{ dezenas: grupo, maximo: 2 }] }));
    expect(r.jogos.length).toBeGreaterThan(0);
    for (const jogo of r.jogos) expect(quantos(jogo, grupo)).toBeLessThanOrEqual(2);
    expect(r.jogos.every((j) => j.every((d) => UNIVERSO.includes(d)))).toBe(true);
    // O verificador, chamado à parte, confirma o mesmo que o resultado traz.
    expect(verificarCobertura(UNIVERSO, r.jogos)).toEqual(r.verificacao);
    // Equivale ao mesmo grupo sem as dezenas de fora.
    const so = gerarFechamento(pedido({ limitados: [{ dezenas: [1, 2, 3, 4], maximo: 2 }] }));
    expect(r.jogos).toEqual(so.jogos);
  });

  it('limitado sem nenhuma dezena no universo não restringe nada', () => {
    const livre = gerarFechamento(pedido(undefined));
    const r = gerarFechamento(pedido({ limitados: [{ dezenas: [22, 23], maximo: 0 }] }));
    expect(r.jogos).toEqual(livre.jogos);
  });

  it('limitado: dezena inválida (fora de 1 a 25) segue sendo erro', () => {
    expect(() => gerarFechamento(pedido({ limitados: [{ dezenas: [1, 26], maximo: 1 }] }))).toThrow(
      ErroFechamento,
    );
  });

  it('junto: vale só com as dezenas de dentro; as de fora nunca entram em jogo', () => {
    const grupo = [5, 6, 24, 25];
    const r = gerarFechamento(pedido({ juntos: [grupo] }));
    for (const jogo of r.jogos) {
      const k = quantos(jogo, [5, 6]);
      expect(k === 0 || k === 2).toBe(true);
      expect(quantos(jogo, [24, 25])).toBe(0);
    }
    expect(verificarCobertura(UNIVERSO, r.jogos)).toEqual(r.verificacao);
    const so = gerarFechamento(pedido({ juntos: [[5, 6]] }));
    expect(r.jogos).toEqual(so.jogos);
  });

  it('junto com menos de 2 dezenas no universo não restringe nada, sem erro', () => {
    const livre = gerarFechamento(pedido(undefined));
    expect(gerarFechamento(pedido({ juntos: [[5, 24]] })).jogos).toEqual(livre.jogos);
    expect(gerarFechamento(pedido({ juntos: [[24, 25]] })).jogos).toEqual(livre.jogos);
  });

  it('junto: grupo de 1 dezena ou repetida segue sendo erro (o grupo em si é inválido)', () => {
    expect(() => gerarFechamento(pedido({ juntos: [[24]] }))).toThrow(ErroFechamento);
    expect(() => gerarFechamento(pedido({ juntos: [[24, 24]] }))).toThrow(ErroFechamento);
  });

  it('faixa: as dezenas de fora do universo não contam e todo jogo respeita a faixa', () => {
    const faixaGrupo = { dezenas: [1, 2, 3, 20, 21, 22], minimo: 0, maximo: 1 };
    const r = gerarFechamento(pedido({ faixas: [faixaGrupo] }));
    for (const jogo of r.jogos) expect(quantos(jogo, [1, 2, 3])).toBeLessThanOrEqual(1);
    expect(jogosForaDasFaixas(UNIVERSO, r.jogos, [faixaGrupo])).toBe(0);
    expect(verificarCobertura(UNIVERSO, r.jogos)).toEqual(r.verificacao);
  });

  it('fixa fora do universo é contradição: erro de restrição, nunca ignorada', () => {
    expect(() => gerarFechamento(pedido({ fixas: [1, 20] }))).toThrow(ErroFechamento);
    let erro: unknown;
    try {
      gerarFechamento(pedido({ fixas: [20] }));
    } catch (e) {
      erro = e;
    }
    expect((erro as ErroFechamento).codigo).toBe('restricao');
    expect((erro as ErroFechamento).message).toContain('20');
  });

  it('todas as restrições juntas, com dezenas de fora em cada grupo', () => {
    const r = gerarFechamento(
      pedido({
        fixas: [1],
        juntos: [[2, 3, 25]],
        limitados: [{ dezenas: [4, 5, 6, 7, 21], maximo: 3 }],
      }),
    );
    for (const jogo of r.jogos) {
      expect(jogo).toContain(1);
      const k = quantos(jogo, [2, 3]);
      expect(k === 0 || k === 2).toBe(true);
      expect(quantos(jogo, [4, 5, 6, 7])).toBeLessThanOrEqual(3);
    }
    expect(verificarCobertura(UNIVERSO, r.jogos)).toEqual(r.verificacao);
  });
});
