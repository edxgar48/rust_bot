import { describe, expect, it } from 'vitest';
import { binomial, contarBits, indicesDeCombinacoes, mascarasDeCombinacoes } from './combinacoes';
import {
  ErroFechamento,
  gerarFechamento,
  verificarCobertura,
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

describe('combinações', () => {
  it('binomial e popcount conferem à mão', () => {
    expect(binomial(21, 15)).toBe(54264);
    expect(binomial(15, 4)).toBe(1365);
    expect(binomial(5, 6)).toBe(0);
    expect(contarBits(0b1011_0001)).toBe(4);
    expect(contarBits(-1)).toBe(32);
  });

  it('máscaras: C(6,2) combinações distintas, em ordem lexicográfica', () => {
    const m = [...mascarasDeCombinacoes(6, 2)];
    expect(m).toHaveLength(15);
    expect(new Set(m).size).toBe(15);
    expect(m[0]).toBe(0b000011);
    expect(m[1]).toBe(0b000101);
    expect(m[14]).toBe(0b110000);
    expect(m.every((x) => contarBits(x) === 2)).toBe(true);
  });

  it('índices planos de C(4,2)', () => {
    expect([...indicesDeCombinacoes(4, 2)]).toEqual([0, 1, 0, 2, 0, 3, 1, 2, 1, 3, 2, 3]);
    expect(indicesDeCombinacoes(4, 0)).toHaveLength(0);
  });
});

describe('verificarCobertura', () => {
  it('universo 16 com 1 jogo: 1 sorteio faz 15 e 15 sorteios fazem 14 (conta à mão)', () => {
    const universo = faixa(1, 16);
    const v = verificarCobertura(universo, [faixa(1, 15)]);
    expect(v.sorteiosVerificados).toBe(16);
    expect(v.distribuicao[15]).toBe(1);
    expect(v.distribuicao[14]).toBe(15);
    expect(v.piorAcerto).toBe(14);
    expect(v.cobertura).toBe(14);
  });

  it('sem jogos não há cobertura', () => {
    const v = verificarCobertura(faixa(1, 16), []);
    expect(v.piorAcerto).toBe(0);
    expect(v.cobertura).toBeNull();
  });

  it('universo 21 com 1 jogo: pior caso é 9 pontos, sem cobertura de 11', () => {
    // O sorteio com as 6 dezenas de fora e 9 do jogo acerta 9.
    const v = verificarCobertura(faixa(1, 21), [faixa(1, 15)]);
    expect(v.sorteiosVerificados).toBe(54264);
    expect(v.piorAcerto).toBe(9);
    expect(v.cobertura).toBeNull();
    expect(v.distribuicao[9]).toBe(5005); // C(15,9) formas de escolher as 9 dezenas do jogo
    expect(v.distribuicao.reduce((a, b) => a + b, 0)).toBe(54264);
  });

  it('confere com a força bruta em universos 17 e 18 com jogos arbitrários', () => {
    const jogos = [
      faixa(1, 15),
      faixa(3, 17),
      [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16, 17],
    ];
    for (const n of [17, 18]) {
      const universo = faixa(1, n);
      const v = verificarCobertura(universo, jogos);
      const ref = piorAcertoForcaBruta(universo, jogos);
      expect(v.piorAcerto).toBe(ref.pior);
      expect(v.sorteiosVerificados).toBe(ref.sorteios);
    }
  });

  it('aceita universo fora de ordem e rejeita jogo inválido', () => {
    const universo = faixa(1, 16).reverse();
    expect(verificarCobertura(universo, [faixa(1, 15)]).cobertura).toBe(14);
    expect(() => verificarCobertura(faixa(1, 16), [faixa(1, 14)])).toThrow(ErroFechamento);
    expect(() => verificarCobertura(faixa(1, 16), [[...faixa(1, 14), 14]])).toThrow(ErroFechamento);
    expect(() => verificarCobertura(faixa(1, 16), [[...faixa(1, 14), 20]])).toThrow(/20/);
    expect(() => verificarCobertura(faixa(1, 15), [])).toThrow(ErroFechamento);
  });
});

describe('gerarFechamento: garantia por conta à mão', () => {
  it('universo 16: um único jogo cobre 14 (qualquer pedido de 11 a 14)', () => {
    for (const g of [11, 12, 13, 14]) {
      const r = gerarFechamento({ universo: faixa(1, 16), cobertura: g });
      expect(r.jogos).toHaveLength(1);
      expect(r.verificacao.cobertura).toBe(14);
      expect(r.avisos).toEqual([]);
    }
  });

  it('universo 17, 14 pontos: o conjunto de 2 dezenas deixadas de fora precisa tocar todo par, então são ao menos 8 jogos', () => {
    // Um jogo deixa 2 de 17 dezenas de fora; 14 pontos pedem que as de fora do sorteio
    // e as de fora do jogo se toquem. Cobrir todos os pares de 17 pontos com pares exige
    // 16 pontos tocados, ou seja, 8 pares no mínimo.
    const r = gerarFechamento({ universo: faixa(1, 17), cobertura: 14 });
    expect(r.jogos.length).toBeGreaterThanOrEqual(8);
    expect(r.verificacao.cobertura).toBe(14);
    expect(piorAcertoForcaBruta(faixa(1, 17), r.jogos).pior).toBeGreaterThanOrEqual(14);
  });

  it('universo 17, 13 pontos: confirma 13 ou mais', () => {
    const r = gerarFechamento({ universo: faixa(1, 17), cobertura: 13 });
    expect(r.verificacao.cobertura).toBeGreaterThanOrEqual(13);
  });
});

describe('gerarFechamento: força bruta em universos pequenos', () => {
  const casos: [number, number][] = [];
  for (const n of [16, 17, 18]) for (const g of [11, 12, 13, 14]) casos.push([n, g]);

  it.each(casos)('universo %i, pedido %i: a garantia verificada é a de força bruta', (n, g) => {
    const universo = faixa(1, n);
    const r = gerarFechamento({ universo, cobertura: g });
    const ref = piorAcertoForcaBruta(universo, r.jogos);
    expect(r.verificacao.sorteiosVerificados).toBe(ref.sorteios);
    expect(r.verificacao.piorAcerto).toBe(ref.pior);
    expect(ref.pior).toBeGreaterThanOrEqual(g);
    expect(r.verificacao.cobertura).toBe(Math.min(ref.pior, 14));
    expect(r.coberturaAlvo).toBe(g);
    // Jogos válidos: 15 dezenas distintas, ordenadas, dentro do universo, sem repetir jogo.
    for (const jogo of r.jogos) {
      expect(jogo).toHaveLength(15);
      expect([...jogo].sort((a, b) => a - b)).toEqual(jogo);
      expect(new Set(jogo).size).toBe(15);
      expect(jogo.every((d) => universo.includes(d))).toBe(true);
    }
    expect(new Set(r.jogos.map((j) => j.join(','))).size).toBe(r.jogos.length);
  });

  it('universo com dezenas espalhadas (até a 25) respeita as dezenas informadas', () => {
    const universo = [2, 3, 5, 7, 8, 11, 12, 14, 17, 18, 20, 21, 22, 23, 24, 25, 1];
    const r = gerarFechamento({ universo, cobertura: 13 });
    expect(r.universo).toEqual([...universo].sort((a, b) => a - b));
    expect(r.jogos.every((j) => j.every((d) => universo.includes(d)))).toBe(true);
    expect(r.verificacao.cobertura).toBeGreaterThanOrEqual(13);
  });

  it('menos pontos pedidos nunca exigem mais jogos que mais pontos (18 dezenas)', () => {
    const tamanhos = [11, 12, 13, 14].map(
      (g) => gerarFechamento({ universo: faixa(1, 18), cobertura: g }).jogos.length,
    );
    expect(tamanhos[0]).toBeLessThanOrEqual(tamanhos[1] as number);
    expect(tamanhos[1]).toBeLessThanOrEqual(tamanhos[2] as number);
    expect(tamanhos[2]).toBeLessThanOrEqual(tamanhos[3] as number);
  });
});

describe('gerarFechamento: universo de 21 dezenas', () => {
  it('11 pontos (fila amostrada do guloso): confirma 11 ou mais e a distribuição soma C(21,15)', () => {
    const r = gerarFechamento({ universo: faixa(1, 21), cobertura: 11 });
    expect(r.verificacao.sorteiosVerificados).toBe(54264);
    expect(r.verificacao.distribuicao.reduce((a, b) => a + b, 0)).toBe(54264);
    expect(r.verificacao.cobertura).toBeGreaterThanOrEqual(11);
    expect(r.jogos.length).toBeGreaterThan(1); // 1 jogo só deixa o pior sorteio em 9 pontos
  }, 30_000);
});

describe('gerarFechamento: determinismo', () => {
  it('mesma entrada, mesmos jogos, e a ordem do universo não importa', () => {
    const a = gerarFechamento({ universo: faixa(1, 19), cobertura: 13 });
    const b = gerarFechamento({ universo: faixa(1, 19), cobertura: 13 });
    const c = gerarFechamento({ universo: faixa(1, 19).reverse(), cobertura: 13 });
    expect(b).toEqual(a);
    expect(c.jogos).toEqual(a.jogos);
  });

  it('jogos saem em ordem lexicográfica', () => {
    const r = gerarFechamento({ universo: faixa(1, 18), cobertura: 14 });
    const textos = r.jogos.map((j) => j.map((d) => String(d).padStart(2, '0')).join(' '));
    expect(textos).toEqual([...textos].sort());
  });
});

describe('gerarFechamento: restrições', () => {
  const universo = faixa(1, 18);

  it('fixas entram em todos os jogos', () => {
    const r = gerarFechamento({ universo, cobertura: 12, restricoes: { fixas: [1, 2, 3] } });
    expect(r.jogos.length).toBeGreaterThan(0);
    for (const j of r.jogos) expect(j).toEqual(expect.arrayContaining([1, 2, 3]));
    expect(r.verificacao.sorteiosVerificados).toBe(816);
  });

  it('grupo junto: cada jogo tem o grupo inteiro ou nenhuma dezena dele', () => {
    const grupo = [4, 5, 6];
    const r = gerarFechamento({ universo, cobertura: 12, restricoes: { juntos: [grupo] } });
    expect(r.jogos.length).toBeGreaterThan(0);
    for (const j of r.jogos) {
      const dentro = grupo.filter((d) => j.includes(d)).length;
      expect([0, 3]).toContain(dentro);
    }
  });

  it('grupo limitado: no máximo K dezenas do grupo por jogo', () => {
    const grupo = [10, 11, 12, 13, 14, 15];
    const r = gerarFechamento({
      universo,
      cobertura: 11,
      restricoes: { limitados: [{ dezenas: grupo, maximo: 4 }] },
    });
    expect(r.jogos.length).toBeGreaterThan(0);
    for (const j of r.jogos) {
      expect(grupo.filter((d) => j.includes(d)).length).toBeLessThanOrEqual(4);
    }
  });

  it('as três restrições juntas valem em todos os jogos, e a garantia mostrada é a de força bruta', () => {
    const restricoes = {
      fixas: [1],
      juntos: [[2, 3]],
      limitados: [{ dezenas: [10, 11, 12, 13], maximo: 3 }],
    };
    const r = gerarFechamento({ universo, cobertura: 11, restricoes });
    expect(r.jogos.length).toBeGreaterThan(0);
    for (const j of r.jogos) {
      expect(j).toContain(1);
      expect([0, 2]).toContain([2, 3].filter((d) => j.includes(d)).length);
      expect([10, 11, 12, 13].filter((d) => j.includes(d)).length).toBeLessThanOrEqual(3);
    }
    const ref = piorAcertoForcaBruta(universo, r.jogos);
    expect(r.verificacao.piorAcerto).toBe(ref.pior);
    expect(r.verificacao.cobertura).toBe(ref.pior >= 11 ? Math.min(ref.pior, 14) : null);
  });

  it('15 fixas em universo 17: só um jogo; 14 pontos são impossíveis e o resultado confirma 13 (conta à mão)', () => {
    // Jogo = as 15 fixas. Um sorteio que sai das fixas as duas dezenas 16 e 17 faz 13.
    const r = gerarFechamento({
      universo: faixa(1, 17),
      cobertura: 14,
      restricoes: { fixas: faixa(1, 15) },
    });
    expect(r.jogos).toEqual([faixa(1, 15)]);
    expect(r.coberturaPedida).toBe(14);
    expect(r.coberturaAlvo).toBe(13);
    expect(r.verificacao.piorAcerto).toBe(13);
    expect(r.verificacao.cobertura).toBe(13);
    expect(r.avisos.map((a) => a.codigo)).toEqual(['cobertura_reduzida']);
  });

  it('sem cobertura: 15 fixas em universo 21 deixam o pior sorteio em 9 pontos e o app diz isso', () => {
    const r = gerarFechamento({
      universo: faixa(1, 21),
      cobertura: 11,
      restricoes: { fixas: faixa(1, 15) },
    });
    expect(r.jogos).toEqual([faixa(1, 15)]);
    expect(r.verificacao.piorAcerto).toBe(9);
    expect(r.verificacao.cobertura).toBeNull();
    expect(r.avisos.map((a) => a.codigo)).toEqual(['sem_cobertura']);
    expect(r.avisos[0]?.mensagem).toMatch(/11 pontos/);
  });

  it('o resultado nunca afirma conjunto mínimo', () => {
    const r = gerarFechamento({ universo, cobertura: 13 });
    expect(Object.keys(r)).not.toContain('minimo');
    expect(JSON.stringify(r)).not.toMatch(/m[ií]nimo/i);
  });
});

describe('gerarFechamento: bordas', () => {
  const base = (p: Partial<PedidoFechamento>): PedidoFechamento => ({
    universo: faixa(1, 17),
    cobertura: 13,
    ...p,
  });
  const codigo = (p: PedidoFechamento): string | undefined => {
    try {
      gerarFechamento(p);
    } catch (e) {
      return e instanceof ErroFechamento ? e.codigo : 'outro';
    }
    return undefined;
  };

  it('universo fora de 16 a 21, repetido, fora de 1..25 ou não inteiro', () => {
    expect(codigo(base({ universo: faixa(1, 15) }))).toBe('universo');
    expect(codigo(base({ universo: faixa(1, 22) }))).toBe('universo');
    expect(codigo(base({ universo: [...faixa(1, 16), 16] }))).toBe('universo');
    expect(codigo(base({ universo: [...faixa(1, 15), 26] }))).toBe('universo');
    expect(codigo(base({ universo: [...faixa(1, 15), 0] }))).toBe('universo');
    expect(codigo(base({ universo: [...faixa(1, 15), 15.5] }))).toBe('universo');
    expect(codigo(base({ universo: [] }))).toBe('universo');
  });

  it('cobertura inválida', () => {
    for (const g of [10, 15, 0, -1, 12.5, Number.NaN]) {
      expect(codigo(base({ cobertura: g }))).toBe('cobertura');
    }
  });

  it('restrição com dezena fora do universo, grupo pequeno, limite inválido, fixa repetida', () => {
    expect(codigo(base({ restricoes: { fixas: [30] } }))).toBe('restricao');
    expect(codigo(base({ restricoes: { fixas: [1, 1] } }))).toBe('restricao');
    expect(codigo(base({ restricoes: { juntos: [[1]] } }))).toBe('restricao');
    expect(codigo(base({ restricoes: { juntos: [[1, 1]] } }))).toBe('restricao');
    expect(codigo(base({ restricoes: { limitados: [{ dezenas: [], maximo: 1 }] } }))).toBe(
      'restricao',
    );
    expect(codigo(base({ restricoes: { limitados: [{ dezenas: [1, 2], maximo: -1 }] } }))).toBe(
      'restricao',
    );
    expect(codigo(base({ restricoes: { limitados: [{ dezenas: [1, 2], maximo: 1.5 }] } }))).toBe(
      'restricao',
    );
  });

  it('restrições contraditórias', () => {
    // Mais de 15 fixas.
    expect(codigo(base({ universo: faixa(1, 20), restricoes: { fixas: faixa(1, 16) } }))).toBe(
      'contraditorias',
    );
    // Fixas além do limite do grupo.
    expect(
      codigo(
        base({ restricoes: { fixas: [1, 2], limitados: [{ dezenas: [1, 2, 3], maximo: 1 }] } }),
      ),
    ).toBe('contraditorias');
    // Grupo junto com uma fixa dentro e limite menor que o grupo: nenhum jogo serve.
    expect(
      codigo(
        base({
          restricoes: {
            fixas: [1],
            juntos: [[1, 2]],
            limitados: [{ dezenas: [1, 2], maximo: 1 }],
          },
        }),
      ),
    ).toBe('contraditorias');
    // Grupo limitado a 0 dezenas contendo mais dezenas do que o jogo pode deixar de fora.
    expect(codigo(base({ restricoes: { limitados: [{ dezenas: faixa(1, 5), maximo: 0 }] } }))).toBe(
      'contraditorias',
    );
  });

  it('a mensagem de erro vem em português', () => {
    expect(() => gerarFechamento(base({ cobertura: 9 }))).toThrow(/cobertura mínima/);
    expect(() => gerarFechamento(base({ universo: [1, 2, 3] }))).toThrow(/16 a 21 dezenas/);
  });

  it('restrições vazias equivalem a nenhuma', () => {
    const a = gerarFechamento(base({}));
    const b = gerarFechamento(base({ restricoes: { fixas: [], juntos: [], limitados: [] } }));
    expect(b).toEqual(a);
  });
});
