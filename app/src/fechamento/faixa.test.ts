// Regra de exclusão por faixa de grupo (9.7): o gerador só considera jogos dentro da faixa, a
// cobertura verificada continua sendo a real e faixa impossível é erro com mensagem.
import { describe, expect, it } from 'vitest';
import {
  ErroFechamento,
  FAIXA_MOLDURA_PADRAO,
  MIOLO,
  MOLDURA,
  avaliarFaixa,
  faixaEspelhada,
  gerarFechamento,
  jogosForaDasFaixas,
  type PedidoFechamento,
} from './index';

const faixa = (de: number, ate: number): number[] =>
  Array.from({ length: ate - de + 1 }, (_, i) => de + i);

/** Referência por força bruta, só com arrays e conjuntos (nada compartilhado com o núcleo). */
function piorAcertoForcaBruta(universo: readonly number[], jogos: readonly (readonly number[])[]) {
  const conjuntos = jogos.map((j) => new Set(j));
  let pior = 15;
  let sorteios = 0;
  const atual: number[] = [];
  const recorrer = (inicio: number): void => {
    if (atual.length === 15) {
      sorteios++;
      let melhor = 0;
      for (const c of conjuntos) {
        let pontos = 0;
        for (const d of atual) if (c.has(d)) pontos++;
        if (pontos > melhor) melhor = pontos;
      }
      if (melhor < pior) pior = melhor;
      return;
    }
    if (universo.length - inicio < 15 - atual.length) return;
    for (let i = inicio; i < universo.length; i++) {
      atual.push(universo[i] as number);
      recorrer(i + 1);
      atual.pop();
    }
  };
  recorrer(0);
  return { pior, sorteios };
}

/** Quantas dezenas do grupo há no jogo (contagem direta). */
const noGrupo = (jogo: readonly number[], grupo: readonly number[]): number =>
  jogo.filter((d) => grupo.includes(d)).length;

const base = (extra: Partial<PedidoFechamento> = {}): PedidoFechamento => ({
  universo: faixa(1, 18),
  cobertura: 13,
  ...extra,
});

const moldura = (minimo: number, maximo: number) => ({
  faixas: [{ dezenas: MOLDURA, minimo, maximo }],
});

function erroDe(pedido: PedidoFechamento): ErroFechamento {
  try {
    gerarFechamento(pedido);
  } catch (e) {
    if (e instanceof ErroFechamento) return e;
    throw e;
  }
  throw new Error('deveria ter lançado ErroFechamento');
}

describe('moldura e miolo', () => {
  it('moldura (16) e miolo (9) juntos são as 25 dezenas, sem repetir (volante 5x5)', () => {
    expect(MOLDURA).toHaveLength(16);
    expect(MIOLO).toHaveLength(9);
    expect([...MOLDURA, ...MIOLO].sort((a, b) => a - b)).toEqual(faixa(1, 25));
    // Miolo = linhas e colunas 2 a 4 do volante 5x5.
    const miolo = faixa(1, 25).filter((d) => {
      const linha = Math.floor((d - 1) / 5);
      const coluna = (d - 1) % 5;
      return linha >= 1 && linha <= 3 && coluna >= 1 && coluna <= 3;
    });
    expect(miolo).toEqual([...MIOLO]);
  });

  it('padrão 9 a 10 da moldura equivale a 5 a 6 do miolo (9+6 = 10+5 = 15)', () => {
    expect(FAIXA_MOLDURA_PADRAO).toEqual({ minimo: 9, maximo: 10 });
    expect(faixaEspelhada(FAIXA_MOLDURA_PADRAO)).toEqual({ minimo: 5, maximo: 6 });
    expect(faixaEspelhada({ minimo: 0, maximo: 15 })).toEqual({ minimo: 0, maximo: 15 });
  });
});

describe('avaliarFaixa (viabilidade)', () => {
  const universo = faixa(1, 21);
  // 1..21: a moldura tem 12 dezenas (1-6, 10, 11, 15, 16, 20, 21) e o miolo 9.

  it('conta o que um jogo pode ter do grupo (k <= dezenas do grupo e 15-k <= de fora)', () => {
    const v = avaliarFaixa(universo, { dezenas: MOLDURA, minimo: 9, maximo: 10 });
    expect(v).toMatchObject({
      viavel: true,
      noUniverso: 12,
      possivelMinimo: 6, // 15 - 9 dezenas de fora
      possivelMaximo: 12,
      efetivoMinimo: 9,
      efetivoMaximo: 10,
    });
  });

  it('recusa mínimo maior que máximo', () => {
    expect(avaliarFaixa(universo, { dezenas: MOLDURA, minimo: 11, maximo: 9 }).viavel).toBe(false);
  });

  it('recusa grupo sem dezenas no universo quando há mínimo, aceita quando não há', () => {
    const grupo = [22, 23, 24, 25];
    expect(avaliarFaixa(universo, { dezenas: grupo, minimo: 1, maximo: 3 }).viavel).toBe(false);
    expect(avaliarFaixa(universo, { dezenas: grupo, minimo: 0, maximo: 3 }).viavel).toBe(true);
  });

  it('recusa faixa que não cabe: mais dezenas do grupo que o universo tem', () => {
    expect(avaliarFaixa(universo, { dezenas: MOLDURA, minimo: 13, maximo: 15 }).viavel).toBe(false);
  });

  it('recusa faixa que deixaria jogo com dezenas demais fora do grupo', () => {
    // 16 dezenas no universo: 10 da moldura e 6 de fora; um jogo tem de 9 a 10 da moldura.
    const v = avaliarFaixa(faixa(1, 16), { dezenas: MOLDURA, minimo: 0, maximo: 8 });
    expect(v.viavel).toBe(false);
    if (!v.viavel) expect(v.detalhe).toContain('de 9 a 10');
  });
});

describe('gerarFechamento com faixa', () => {
  it('todo jogo gerado respeita a faixa (contagem direta, universo 1..21, 9 a 10 da moldura)', () => {
    const r = gerarFechamento({
      universo: faixa(1, 21),
      cobertura: 12,
      restricoes: moldura(9, 10),
    });
    expect(r.jogos.length).toBeGreaterThan(0);
    for (const jogo of r.jogos) {
      expect(jogo).toHaveLength(15);
      const k = noGrupo(jogo, MOLDURA);
      expect(k).toBeGreaterThanOrEqual(9);
      expect(k).toBeLessThanOrEqual(10);
      // e, por consequência, 5 a 6 do miolo
      const m = noGrupo(jogo, MIOLO);
      expect(m).toBeGreaterThanOrEqual(5);
      expect(m).toBeLessThanOrEqual(6);
    }
    expect(jogosForaDasFaixas(r.universo, r.jogos, moldura(9, 10).faixas)).toBe(0);
  }, 30000);

  it('cobertura verificada confere com a enumeração independente (universos 17 e 18)', () => {
    for (const n of [17, 18]) {
      for (const [min, max] of [
        [8, 11],
        [9, 10],
        [10, 10],
      ] as const) {
        const universo = faixa(1, n);
        const r = gerarFechamento({ universo, cobertura: 13, restricoes: moldura(min, max) });
        for (const jogo of r.jogos) {
          const k = noGrupo(jogo, MOLDURA);
          expect(k >= min && k <= max).toBe(true);
        }
        const ref = piorAcertoForcaBruta(universo, r.jogos);
        expect(r.verificacao.sorteiosVerificados).toBe(ref.sorteios);
        expect(r.verificacao.piorAcerto).toBe(ref.pior);
        expect(r.verificacao.cobertura).toBe(ref.pior >= 11 ? Math.min(ref.pior, 14) : null);
      }
    }
  });

  it('a cobertura real pode ficar menor que a pedida, com aviso', () => {
    const r = gerarFechamento({
      universo: faixa(1, 18),
      cobertura: 14,
      restricoes: moldura(10, 10),
    });
    const ref = piorAcertoForcaBruta(r.universo, r.jogos);
    expect(r.verificacao.piorAcerto).toBe(ref.pior);
    if ((r.verificacao.cobertura ?? 0) < 14) {
      expect(r.avisos.length).toBeGreaterThan(0);
    }
  });

  it('é determinístico', () => {
    const pedido = base({ restricoes: moldura(9, 10) });
    const a = gerarFechamento(pedido);
    const b = gerarFechamento(pedido);
    expect(a.jogos).toEqual(b.jogos);
    expect(a.verificacao).toEqual(b.verificacao);
  });

  it('mínimo = máximo: todos os jogos têm exatamente essa quantidade', () => {
    const r = gerarFechamento(base({ restricoes: moldura(10, 10) }));
    expect(r.jogos.length).toBeGreaterThan(0);
    for (const jogo of r.jogos) expect(noGrupo(jogo, MOLDURA)).toBe(10);
  });

  it('só com mínimo (máximo 15): nenhum jogo com menos que o mínimo', () => {
    const r = gerarFechamento(base({ restricoes: moldura(10, 15) }));
    for (const jogo of r.jogos) expect(noGrupo(jogo, MOLDURA)).toBeGreaterThanOrEqual(10);
  });

  it('grupo com dezenas fora do universo: só as do universo contam', () => {
    // O grupo traz 22 a 25, que não estão em 1..18: contam só 1 a 5.
    const grupo = [1, 2, 3, 4, 5, 22, 23, 24, 25];
    const r = gerarFechamento(
      base({ restricoes: { faixas: [{ dezenas: grupo, minimo: 4, maximo: 5 }] } }),
    );
    expect(r.jogos.length).toBeGreaterThan(0);
    for (const jogo of r.jogos) {
      const k = noGrupo(jogo, grupo);
      expect(k >= 4 && k <= 5).toBe(true);
    }
  });

  it('grupo sem dezenas no universo e mínimo 0: a regra não restringe nada', () => {
    const sem = gerarFechamento(base());
    const com = gerarFechamento(
      base({ restricoes: { faixas: [{ dezenas: [22, 23, 24, 25], minimo: 0, maximo: 2 }] } }),
    );
    expect(com.jogos).toEqual(sem.jogos);
  });

  it('combina com fixas, grupo junto e grupo limitado (todas respeitadas)', () => {
    const r = gerarFechamento(
      base({
        restricoes: {
          fixas: [7],
          juntos: [[12, 13]],
          limitados: [{ dezenas: [17, 18], maximo: 1 }],
          ...moldura(8, 11),
        },
      }),
    );
    expect(r.jogos.length).toBeGreaterThan(0);
    for (const jogo of r.jogos) {
      expect(jogo).toContain(7);
      expect(jogo.includes(12)).toBe(jogo.includes(13));
      expect(noGrupo(jogo, [17, 18])).toBeLessThanOrEqual(1);
      const k = noGrupo(jogo, MOLDURA);
      expect(k >= 8 && k <= 11).toBe(true);
    }
  });

  it('compatibilidade: sem faixas o resultado não muda, e uma faixa 0 a K equivale ao grupo limitado a K', () => {
    const limitado = { dezenas: [10, 11, 12, 13], maximo: 3 };
    const a = gerarFechamento(base({ restricoes: { limitados: [limitado] } }));
    const b = gerarFechamento(base({ restricoes: { limitados: [limitado], faixas: [] } }));
    expect(b.jogos).toEqual(a.jogos);
    const c = gerarFechamento(
      base({ restricoes: { faixas: [{ dezenas: [10, 11, 12, 13], minimo: 0, maximo: 3 }] } }),
    );
    expect(c.jogos).toEqual(a.jogos);
  });
});

describe('faixa inválida ou contraditória: ErroFechamento em português', () => {
  it('faixa impossível para o universo', () => {
    const e = erroDe({ universo: faixa(1, 16), cobertura: 13, restricoes: moldura(11, 12) });
    expect(e.codigo).toBe('contraditorias');
    expect(e.message).toMatch(/^As restrições se contradizem: a faixa de 11 a 12/);
  });

  it('mínimo maior que o máximo', () => {
    const e = erroDe(base({ restricoes: moldura(10, 9) }));
    expect(e.codigo).toBe('contraditorias');
    expect(e.message).toContain('o mínimo (10) é maior que o máximo (9)');
  });

  it('universo sem dezenas do grupo e mínimo maior que 0', () => {
    const e = erroDe(
      base({
        universo: faixa(1, 21),
        restricoes: { faixas: [{ dezenas: [22, 23, 24, 25], minimo: 1, maximo: 2 }] },
      }),
    );
    expect(e.codigo).toBe('contraditorias');
    expect(e.message).toContain('nenhuma dezena do grupo está no universo');
  });

  it('fixas demais dentro do grupo para o máximo da faixa', () => {
    const e = erroDe(
      base({
        restricoes: {
          fixas: [1, 2, 3],
          faixas: [{ dezenas: [1, 2, 3, 4], minimo: 0, maximo: 2 }],
        },
      }),
    );
    expect(e.codigo).toBe('contraditorias');
  });

  it('fixas que impedem o mínimo: nenhum jogo cumpre a regra', () => {
    // 6 fixas do miolo deixam, no máximo, 9 da moldura, abaixo do mínimo de 10.
    const e = erroDe(
      base({
        universo: faixa(1, 21),
        restricoes: { fixas: [7, 8, 9, 12, 13, 14], ...moldura(10, 15) },
      }),
    );
    expect(e.codigo).toBe('contraditorias');
  });

  it('grupo vazio, repetido ou fora de 1 a 25; limites não inteiros ou fora de 0 a 25', () => {
    const codigo = (restricoes: PedidoFechamento['restricoes']) =>
      erroDe(base({ restricoes })).codigo;
    expect(codigo({ faixas: [{ dezenas: [], minimo: 0, maximo: 1 }] })).toBe('restricao');
    expect(codigo({ faixas: [{ dezenas: [1, 1], minimo: 0, maximo: 1 }] })).toBe('restricao');
    expect(codigo({ faixas: [{ dezenas: [0, 1], minimo: 0, maximo: 1 }] })).toBe('restricao');
    expect(codigo({ faixas: [{ dezenas: [1, 26], minimo: 0, maximo: 1 }] })).toBe('restricao');
    expect(codigo({ faixas: [{ dezenas: [1, 2], minimo: -1, maximo: 1 }] })).toBe('restricao');
    expect(codigo({ faixas: [{ dezenas: [1, 2], minimo: 0, maximo: 1.5 }] })).toBe('restricao');
    expect(codigo({ faixas: [{ dezenas: [1, 2], minimo: 0, maximo: 99 }] })).toBe('restricao');
  });
});

describe('jogosForaDasFaixas (verificador da regra)', () => {
  it('conta os jogos que violam o mínimo ou o máximo, só com as dezenas do universo', () => {
    const universo = faixa(1, 18);
    const f = [{ dezenas: [1, 2, 3, 4, 5, 6], minimo: 2, maximo: 4 }];
    const jogos = [
      faixa(1, 15), // 6 do grupo: acima do máximo
      faixa(4, 18), // 3 do grupo (4, 5, 6): dentro
      [1, 2, 3, ...faixa(7, 18)].slice(0, 15), // 3 do grupo: dentro
      faixa(7, 18).concat([1]).slice(0, 13), // 1 do grupo: abaixo do mínimo
    ];
    expect(jogosForaDasFaixas(universo, jogos, f)).toBe(2);
    expect(jogosForaDasFaixas(universo, jogos, [])).toBe(0);
  });
});
