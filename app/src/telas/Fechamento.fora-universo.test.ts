// Grupos de dezenas com as 25 dezenas disponíveis (decisão do usuário 2026-11-25): as de fora do
// universo levam a marca "fora" em texto, seguem selecionáveis, não contam nos grupos e mudar o
// universo não as apaga. Fixa de fora entra no universo (se couber) ou bloqueia o cálculo.
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  bola,
  botao,
  calcular,
  desmontar,
  faixa,
  marcar,
  montar as montarApoio,
  secaoEl,
  t,
  texto,
  universoEl,
} from '../../testes/apoio-fechamento';
import { ServidorFalso } from '../../testes/servidor-falso';
import * as nucleo from '../fechamento';
import { lerEstadoFechamento, limparEstadoFechamento } from './estado-fechamento';

vi.mock('../fechamento', async (original) => {
  const real = await original<typeof import('../fechamento')>();
  return { ...real, executarFechamento: vi.fn(real.executarFechamento) };
});
const executar = vi.mocked(nucleo.executarFechamento);

const montar = () => montarApoio(new ServidorFalso());
const fixas = (a: HTMLElement) => secaoEl(a, 'titulo-fixas');
const juntos = (a: HTMLElement) => secaoEl(a, 'titulo-juntos');
const limitados = (a: HTMLElement) => secaoEl(a, 'titulo-limitados');

beforeEach(() => {
  localStorage.clear();
  limparEstadoFechamento();
});
afterEach(() => {
  desmontar();
  limparEstadoFechamento();
  location.hash = '';
});

describe('Fechamento: grupos com dezenas fora do universo', () => {
  it('os seletores mostram as 25 dezenas; as de fora trazem "fora" em texto e no rótulo', () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    for (const secao of [fixas(alvo), juntos(alvo), limitados(alvo)]) {
      expect(secao.querySelectorAll('button[aria-pressed]')).toHaveLength(25);
      expect(secao.querySelectorAll('.fora')).toHaveLength(9); // 17 a 25
      expect(secao.querySelector('button[aria-label="Dezena 5"]')).not.toBeNull();
      expect(
        secao.querySelector(`button[aria-label="${t.grupos.dezenaForaRotulo(20)}"]`),
      ).not.toBeNull();
    }
    // O universo em si não muda: ainda 16 marcadas.
    expect(universoEl(alvo).querySelectorAll('button[aria-pressed="true"]')).toHaveLength(16);
  });

  it('a marca é texto: some quando a dezena entra no universo e volta quando sai', () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    const foras = () => limitados(alvo).querySelectorAll('.fora').length;
    expect(foras()).toBe(9);
    bola(universoEl(alvo), 17).click();
    flushSync();
    expect(foras()).toBe(8);
    bola(universoEl(alvo), 17).click();
    flushSync();
    expect(foras()).toBe(9);
  });

  it('grupo limitado com dezenas de fora: aviso de quantas contam, vai inteiro no pedido e o resultado o respeita', async () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 19));
    marcar(limitados(alvo), [1, 2, 3, 22, 23]);
    expect(texto(limitados(alvo))).toContain(t.grupos.foraNoRascunho(2));
    botao(alvo, t.grupos.limitados.adicionar)!.click();
    flushSync();
    expect(texto(limitados(alvo))).toContain(t.grupos.situacao.limitadoParcial(3, 5));

    await calcular(alvo);
    await vi.waitFor(() => expect(executar).toHaveBeenCalledTimes(1));
    expect(executar.mock.calls[0]![0].restricoes).toEqual({
      limitados: [{ dezenas: [1, 2, 3, 22, 23], maximo: 1 }],
    });
    await vi.waitFor(() => expect(texto(alvo)).toContain(t.resultado.titulo));
    // O resultado respeita o grupo (máximo 1): no máximo uma das dezenas 1, 2, 3 em cada jogo.
    const jogos = alvo.querySelectorAll('.jogos .dezenas');
    expect(jogos.length).toBeGreaterThan(0);
    for (const li of jogos) {
      const dezenas = texto(li).split(' ').map(Number);
      expect(dezenas.filter((d) => [1, 2, 3].includes(d)).length).toBeLessThanOrEqual(1);
    }
  });

  it('grupo limitado sem dezena no universo avisa e não restringe nada', () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    marcar(limitados(alvo), [22, 23]);
    botao(alvo, t.grupos.limitados.adicionar)!.click();
    flushSync();
    expect(texto(limitados(alvo))).toContain(t.grupos.situacao.limitadoNenhuma);
  });

  it('grupo junto: vale só com as dezenas de dentro; menos de 2 avisa, sem erro', async () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    marcar(juntos(alvo), [5, 6, 24]);
    botao(alvo, t.grupos.juntos.adicionar)!.click();
    flushSync();
    expect(texto(juntos(alvo))).toContain(t.grupos.situacao.juntoParcial(2, 3));

    marcar(juntos(alvo), [7, 25]);
    botao(alvo, t.grupos.juntos.adicionar)!.click();
    flushSync();
    expect(texto(juntos(alvo))).toContain(t.grupos.situacao.juntoPoucas(1));
    expect(alvo.querySelector('[role="alert"]')).toBeNull();
    // Calcular segue habilitado: grupo que não restringe não é erro.
    expect(botao(alvo, t.calcular)!.disabled).toBe(false);
    await calcular(alvo);
    await vi.waitFor(() => expect(texto(alvo)).toContain(t.resultado.titulo));
    expect(alvo.querySelector('[role="alert"]')).toBeNull();
    expect(executar.mock.calls[0]![0].restricoes!.juntos).toEqual([
      [5, 6, 24],
      [7, 25],
    ]);
  });

  it('mudar o universo preserva os grupos; a situação é recalculada sobre a interseção', () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    marcar(juntos(alvo), [3, 4]);
    botao(alvo, t.grupos.juntos.adicionar)!.click();
    marcar(limitados(alvo), [8, 9, 10]);
    botao(alvo, t.grupos.limitados.adicionar)!.click();
    marcar(juntos(alvo), [11]); // rascunho em andamento
    flushSync();

    // Esvazia o universo: nada some dos grupos nem do rascunho.
    botao(alvo, t.universo.limpar)!.click();
    flushSync();
    expect(texto(juntos(alvo))).toContain(t.grupos.juntos.descricao('03 04'));
    expect(texto(juntos(alvo))).toContain(t.grupos.situacao.juntoPoucas(0));
    expect(texto(limitados(alvo))).toContain(t.grupos.limitados.descricao('08 09 10', 1));
    expect(texto(limitados(alvo))).toContain(t.grupos.situacao.limitadoNenhuma);
    expect(juntos(alvo).querySelectorAll('button[aria-pressed="true"]')).toHaveLength(1);

    // Remarca o universo (sem a 4): a situação acompanha, o grupo continua o mesmo.
    marcar(
      universoEl(alvo),
      faixa(1, 21).filter((d) => d !== 4),
    );
    expect(texto(juntos(alvo))).toContain(t.grupos.juntos.descricao('03 04'));
    expect(texto(juntos(alvo))).toContain(t.grupos.situacao.juntoPoucas(1));
    expect(texto(limitados(alvo))).not.toContain(t.grupos.situacao.limitadoNenhuma);
  });

  it('os grupos podem ser montados antes do universo', () => {
    const alvo = montar();
    marcar(juntos(alvo), [3, 4]);
    botao(alvo, t.grupos.juntos.adicionar)!.click();
    flushSync();
    expect(texto(juntos(alvo))).toContain(t.grupos.juntos.descricao('03 04'));
    expect(texto(juntos(alvo))).toContain(t.grupos.situacao.juntoPoucas(0));
    marcar(universoEl(alvo), faixa(1, 16));
    expect(juntos(alvo).querySelector('.situacao')).toBeNull(); // 3 e 4 estão no universo
  });

  it('fixa de fora entra no universo quando cabe', () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    marcar(fixas(alvo), [20]);
    expect(texto(fixas(alvo))).toContain(t.grupos.fixas.resumo(1));
    expect(universoEl(alvo).querySelectorAll('button[aria-pressed="true"]')).toHaveLength(17);
    expect(bola(universoEl(alvo), 20).getAttribute('aria-pressed')).toBe('true');
    expect(fixas(alvo).querySelector('[role="alert"]')).toBeNull();
  });

  it('fixa de fora com o universo cheio é recusada com aviso em texto', () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 21));
    marcar(fixas(alvo), [25]);
    expect(texto(fixas(alvo))).toContain(t.grupos.fixas.semVaga(25, 21));
    expect(texto(fixas(alvo))).toContain(t.grupos.fixas.resumo(0));
    expect(universoEl(alvo).querySelectorAll('button[aria-pressed="true"]')).toHaveLength(21);
  });

  it('fixa que ficou fora do universo bloqueia Calcular, avisa e some ao resolver', () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 17));
    marcar(fixas(alvo), [17]);
    bola(universoEl(alvo), 17).click(); // 17 sai do universo, continua fixa
    marcar(universoEl(alvo), [18]);
    flushSync();
    expect(botao(alvo, t.calcular)!.disabled).toBe(true);
    expect(texto(alvo)).toContain(t.grupos.fixas.foraDoUniverso('17'));
    expect(texto(alvo)).toContain(t.calcularBloqueadoFixas);
    // Resolver: devolver a 17 ao universo...
    bola(universoEl(alvo), 17).click();
    flushSync();
    expect(botao(alvo, t.calcular)!.disabled).toBe(false);
    expect(texto(alvo)).not.toContain(t.calcularBloqueadoFixas);
    // ...ou desmarcá-la das fixas.
    bola(universoEl(alvo), 17).click();
    flushSync();
    expect(botao(alvo, t.calcular)!.disabled).toBe(true);
    bola(fixas(alvo), 17).click();
    flushSync();
    expect(botao(alvo, t.calcular)!.disabled).toBe(false);
  });

  it('os textos de grupos usam "cobertura" e nunca a palavra proibida', () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    expect(texto(alvo)).not.toMatch(/garant/i);
    expect(texto(alvo)).toContain(t.grupos.ajuda);
  });

  it('persistência: ao voltar à tela, grupos com dezenas de fora continuam como estavam', () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    marcar(limitados(alvo), [1, 22]);
    botao(alvo, t.grupos.limitados.adicionar)!.click();
    flushSync();
    expect(lerEstadoFechamento()!.limitados).toEqual([{ dezenas: [1, 22], maximo: 1 }]);
    desmontar();
    const volta = montar();
    expect(texto(limitados(volta))).toContain(t.grupos.limitados.descricao('01 22', 1));
    expect(texto(limitados(volta))).toContain(t.grupos.situacao.limitadoParcial(1, 2));
  });
});
