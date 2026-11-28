// Sugestão pela Força (9.4): universo e grupos a partir da tabela_geral REAL (fixture), conferidos
// por um cálculo independente sobre o JSON cru (sem passar por linhasDaTabela nem agruparPorEvidencia).
import { describe, expect, it } from 'vitest';
import { lerFixtureTexto } from '../../testes/servidor-falso';
import type { TabelaGeralV1 } from '../dados/tipos';
import { validarTabelaGeral } from '../dados/validacao';
import { gerarFechamento } from '../fechamento';
import {
  QUANTIDADE_SUGERIDA_PADRAO,
  quantidadeValida,
  sugerirGrupos,
  sugerirUniverso,
} from './sugestao-fechamento';

interface Cru {
  dezena: number;
  posicao: number;
  evidencia_grau: string | null;
  evidencia_direcao: string | null;
}
const bruto = JSON.parse(lerFixtureTexto('lotofacil/tabela_geral.json')) as {
  concurso: number;
  dezenas: Cru[];
};
const tabela: TabelaGeralV1 = validarTabelaGeral(bruto, 'lotofacil');

/** As n dezenas de menor posição, direto do JSON. */
const topo = (n: number): number[] =>
  [...bruto.dezenas]
    .sort((a, b) => a.posicao - b.posicao)
    .slice(0, n)
    .map((d) => d.dezena)
    .sort((a, b) => a - b);

describe('sugerirUniverso', () => {
  it.each([16, 17, 18, 19, 20, 21])('N = %i: as N dezenas mais bem posicionadas', (n) => {
    const s = sugerirUniverso(tabela, n)!;
    expect(s.universo).toEqual(topo(n));
    expect(s.universo).toHaveLength(n);
    expect(s.concurso).toBe(bruto.concurso);
  });

  it('a de N maior contém a de N menor (o ranking é um só)', () => {
    const pequeno = sugerirUniverso(tabela, 16)!.universo;
    const grande = sugerirUniverso(tabela, 21)!.universo;
    expect(pequeno.every((d) => grande.includes(d))).toBe(true);
  });

  it('o universo da fixture (conferido à mão no JSON): top 16 por posição', () => {
    // Posições 1..16 da fixture: 25 3 19 5 4 17 15 24 12 11 8 9 18 1 23 16.
    expect(sugerirUniverso(tabela, 16)!.universo).toEqual(
      [25, 3, 19, 5, 4, 17, 15, 24, 12, 11, 8, 9, 18, 1, 23, 16].sort((a, b) => a - b),
    );
  });

  it('N fora de 16 a 21 ou não inteiro: sem sugestão', () => {
    for (const n of [0, 15, 22, 16.5, Number.NaN, -1]) {
      expect(sugerirUniverso(tabela, n)).toBeNull();
      expect(quantidadeValida(n)).toBe(false);
    }
    expect(quantidadeValida(QUANTIDADE_SUGERIDA_PADRAO)).toBe(true);
  });

  it('tabela com menos dezenas que N: sem sugestão', () => {
    const curta = { ...tabela, dezenas: tabela.dezenas.slice(0, 17) };
    expect(sugerirUniverso(curta, 18)).toBeNull();
    expect(sugerirUniverso(curta, 17)).not.toBeNull();
  });

  describe('com fixas (decisão do usuário 2026-11-27: a sugestão mantém as fixas)', () => {
    const ranking = [...bruto.dezenas].sort((a, b) => a.posicao - b.posicao).map((d) => d.dezena);
    const ordenado = (l: number[]): number[] => [...l].sort((a, b) => a - b);

    it('sem fixas: igual ao comportamento sem o argumento', () => {
      for (const n of [16, 18, 21]) {
        const s = sugerirUniverso(tabela, n, [])!;
        expect(s.universo).toEqual(topo(n));
        expect(s.universo).toEqual(sugerirUniverso(tabela, n)!.universo);
        expect(s.sugeridas).toBe(n);
        expect(s.mantidas).toBe(0);
        expect(s.fixasExcedem).toBe(false);
      }
    });

    it('fixas entre as melhores: o universo é o mesmo das N melhores', () => {
      const fixas = [25, 3]; // posições 1 e 2 na fixture
      const s = sugerirUniverso(tabela, 18, fixas)!;
      expect(s.universo).toEqual(topo(18));
      expect(s.mantidas).toBe(2);
      expect(s.sugeridas).toBe(16);
    });

    it('fixas fora das melhores: entram, e as melhores completam até N (as piores saem)', () => {
      const fixas = ranking.slice(-2); // as duas piores posições da tabela
      expect(topo(18)).not.toContain(fixas[0]);
      expect(topo(18)).not.toContain(fixas[1]);
      const s = sugerirUniverso(tabela, 18, fixas)!;
      // À parte: fixas + as 16 primeiras do ranking (nenhuma delas é fixa).
      expect(s.universo).toEqual(ordenado([...fixas, ...ranking.slice(0, 16)]));
      expect(s.universo).toHaveLength(18);
      expect(fixas.every((d) => s.universo.includes(d))).toBe(true);
      expect(s.sugeridas).toBe(16);
      expect(s.mantidas).toBe(2);
      expect(s.fixasExcedem).toBe(false);
    });

    it('mistura de fixa dentro e fora: não repete nem conta duas vezes', () => {
      const pior = ranking[ranking.length - 1]!;
      const s = sugerirUniverso(tabela, 16, [ranking[0]!, pior, pior])!;
      expect(s.universo).toEqual(ordenado([pior, ...ranking.slice(0, 15)]));
      expect(new Set(s.universo).size).toBe(16);
      expect(s.mantidas).toBe(2);
      expect(s.sugeridas).toBe(14);
    });

    it('fixas == N: o universo é só as fixas', () => {
      const fixas = ranking.slice(-16);
      const s = sugerirUniverso(tabela, 16, fixas)!;
      expect(s.universo).toEqual(ordenado(fixas));
      expect(s.sugeridas).toBe(0);
      expect(s.mantidas).toBe(16);
      expect(s.fixasExcedem).toBe(false);
    });

    it('fixas > N: nada é sugerido e fixasExcedem avisa', () => {
      const s = sugerirUniverso(tabela, 16, ranking.slice(0, 17))!;
      expect(s.fixasExcedem).toBe(true);
      expect(s.universo).toEqual([]);
      expect(s.mantidas).toBe(17);
    });

    it('nunca sobra fixa fora do universo sugerido', () => {
      for (let n = 16; n <= 21; n++) {
        for (const fixas of [[], ranking.slice(-3), ranking.slice(5, 9), ranking.slice(0, n)]) {
          const s = sugerirUniverso(tabela, n, fixas)!;
          expect(fixas.every((d) => s.universo.includes(d))).toBe(true);
          expect(s.universo).toHaveLength(n);
        }
      }
    });
  });

  it('não altera a tabela recebida', () => {
    const copia = JSON.stringify(tabela);
    sugerirUniverso(tabela, 18);
    sugerirGrupos(tabela, topo(18));
    expect(JSON.stringify(tabela)).toBe(copia);
  });
});

describe('sugerirGrupos', () => {
  /** Grupos calculados à parte: agrupa o JSON cru por grau|direção. */
  function esperado(universo: readonly number[]): Map<string, number[]> {
    const mapa = new Map<string, number[]>();
    for (const d of bruto.dezenas) {
      if (d.evidencia_grau === null || d.evidencia_direcao === null) continue;
      if (!universo.includes(d.dezena)) continue;
      const chave = `${d.evidencia_grau}|${d.evidencia_direcao}`;
      mapa.set(chave, [...(mapa.get(chave) ?? []), d.dezena]);
    }
    for (const [chave, dezenas] of [...mapa]) {
      if (dezenas.length < 2) mapa.delete(chave);
      else
        mapa.set(
          chave,
          dezenas.sort((a, b) => a - b),
        );
    }
    return mapa;
  }

  it('cada grupo de evidência com 2+ dezenas no universo vira uma sugestão, e só ele', () => {
    const universo = topo(18);
    const grupos = sugerirGrupos(tabela, universo);
    const esp = esperado(universo);
    expect(new Map(grupos.map((g) => [g.chave, [...g.dezenas]]))).toEqual(esp);
    // Fixture, à mão (top 18): fraca|vies = 8 25; fraca|acaso tem 8 dezenas; muito_fraca|acaso 6.
    expect(grupos.find((g) => g.chave === 'fraca|vies')!.dezenas).toEqual([8, 25]);
    expect(grupos.find((g) => g.chave === 'fraca|acaso')!.dezenas).toEqual([
      3, 4, 5, 9, 12, 15, 18, 19,
    ]);
    expect(grupos.find((g) => g.chave === 'muito_fraca|acaso')!.dezenas).toEqual([
      1, 7, 13, 17, 23, 24,
    ]);
    // 11 (muito fraca, viés) e 16 (forte, viés) ficam sozinhos no grupo: não viram sugestão.
    expect(grupos.some((g) => g.chave === 'muito_fraca|vies' || g.chave === 'forte|vies')).toBe(
      false,
    );
  });

  it('só dezenas do universo; mudar o universo muda os grupos', () => {
    const pequeno = topo(16);
    const grupos = sugerirGrupos(tabela, pequeno);
    expect(grupos.every((g) => g.dezenas.every((d) => pequeno.includes(d)))).toBe(true);
    expect(new Map(grupos.map((g) => [g.chave, [...g.dezenas]]))).toEqual(esperado(pequeno));
    expect(sugerirGrupos(tabela, [])).toEqual([]);
    expect(sugerirGrupos(tabela, [25])).toEqual([]);
  });

  it('o máximo sugerido é a parcela média do grupo num jogo (arredondada para cima), menor que o grupo', () => {
    for (const n of [16, 17, 18, 19, 20, 21]) {
      for (const g of sugerirGrupos(tabela, topo(n))) {
        expect(g.maximoSugerido).toBe(
          Math.min(g.dezenas.length - 1, Math.ceil((g.dezenas.length * 15) / n)),
        );
        expect(g.maximoSugerido).toBeGreaterThanOrEqual(1);
        expect(g.maximoSugerido).toBeLessThan(g.dezenas.length);
        // Um jogo deixa de fora só n-15 dezenas: tem pelo menos tamanho-(n-15) do grupo.
        expect(g.maximoSugerido).toBeGreaterThanOrEqual(g.dezenas.length - (n - 15));
      }
    }
    // À mão: N = 18, grupo "Fraca · acaso" com 8 dezenas -> ceil(8 x 15 / 18) = ceil(6,67) = 7.
    const acaso = sugerirGrupos(tabela, topo(18)).find((g) => g.chave === 'fraca|acaso')!;
    expect(acaso.maximoSugerido).toBe(7);
  });

  it('cada grupo sugerido, sozinho, como junto ou como limitado, gera um fechamento (nunca contradiz)', () => {
    for (const n of [16, 18, 21]) {
      const universo = topo(n);
      for (const g of sugerirGrupos(tabela, universo)) {
        const comoLimitado = gerarFechamento({
          universo,
          cobertura: 11,
          restricoes: { limitados: [{ dezenas: g.dezenas, maximo: g.maximoSugerido }] },
        });
        expect(comoLimitado.jogos.length).toBeGreaterThan(0);
        const comoJunto = gerarFechamento({
          universo,
          cobertura: 11,
          restricoes: { juntos: [[...g.dezenas]] },
        });
        expect(comoJunto.jogos.length).toBeGreaterThan(0);
        // O limite vale em todos os jogos.
        for (const jogo of comoLimitado.jogos) {
          expect(jogo.filter((d) => g.dezenas.includes(d)).length).toBeLessThanOrEqual(
            g.maximoSugerido,
          );
        }
      }
    }
  }, 60000);

  it('rótulo é o mesmo da Força ("Fraca · viés") e "sem evidência" nunca é sugerida', () => {
    const grupos = sugerirGrupos(tabela, topo(21));
    expect(grupos.find((g) => g.chave === 'fraca|vies')!.rotulo).toBe('Fraca · viés');
    const semEvidencia: TabelaGeralV1 = {
      ...tabela,
      dezenas: tabela.dezenas.map((d) => ({ ...d, evidenciaGrau: null, evidenciaDirecao: null })),
    };
    expect(sugerirGrupos(semEvidencia, topo(21))).toEqual([]);
  });
});
