// Tela Fechamento (9.3): universo, cobertura, grupos, cálculo com progresso e cancelamento,
// cobertura VERIFICADA (a real, não a pedida) e estados de erro. Os cenários reais usam o
// núcleo de verdade (o jsdom não tem Worker, então roda o fallback na thread); cancelamento,
// teto e falhas usam um `executarFechamento` controlado.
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
  radio,
  secaoEl,
  t,
  texto,
  universoEl,
} from '../../testes/apoio-fechamento';
import { ServidorFalso } from '../../testes/servidor-falso';
import * as nucleo from '../fechamento';
import { ErroFechamento, type ResultadoFechamento } from '../fechamento';
import { textos } from '../lib/textos';
import { limparEstadoFechamento } from './estado-fechamento';

vi.mock('../fechamento', async (original) => {
  const real = await original<typeof import('../fechamento')>();
  return { ...real, executarFechamento: vi.fn(real.executarFechamento) };
});

const executar = vi.mocked(nucleo.executarFechamento);
const executarReal = executar.getMockImplementation()!;

let servidor = new ServidorFalso();
function montar(hash = '#/conferir?loteria=lotofacil&secao=fechamento'): HTMLElement {
  return montarApoio(servidor, { hash });
}
const pausa = (ms = 20) => new Promise((ok) => setTimeout(ok, ms));

function resultadoFalso(jogos: number): ResultadoFechamento {
  return {
    universo: faixa(1, 17),
    coberturaPedida: 14,
    coberturaAlvo: 14,
    jogos: Array.from({ length: jogos }, (_, i) => [...faixa(1, 14), 15 + (i % 3)]),
    verificacao: {
      sorteiosVerificados: 136,
      piorAcerto: 14,
      cobertura: 14,
      distribuicao: new Array<number>(16).fill(0),
    },
    avisos: [],
  };
}

beforeEach(() => {
  localStorage.clear();
  limparEstadoFechamento();
  servidor = new ServidorFalso();
  executar.mockImplementation(executarReal);
});

afterEach(() => {
  desmontar();
  limparEstadoFechamento();
  location.hash = '';
});

describe('Fechamento: estado inicial e Lotofácil', () => {
  it('mostra título, explicação sem a palavra "garantia" e os avisos de jogo', () => {
    const alvo = montar();
    expect(texto(alvo.querySelector('h2'))).toBe(t.titulo);
    const tudo = texto(alvo);
    expect(tudo).toContain('cobertura');
    expect(tudo).not.toMatch(/garant/i);
    expect(tudo).toContain('não aumenta a chance de acertar o sorteio');
    expect(tudo).toContain(textos.avisos.jogoResponsavel);
    // 25 dezenas no volante do universo; nenhuma marcada.
    expect(universoEl(alvo).querySelectorAll('button[aria-pressed]')).toHaveLength(25);
    expect(universoEl(alvo).querySelectorAll('button[aria-pressed="true"]')).toHaveLength(0);
  });

  it('com universo incompleto, Calcular fica desabilitado e a mensagem explica', () => {
    const alvo = montar();
    expect(botao(alvo, t.calcular)!.disabled).toBe(true);
    expect(texto(alvo)).toContain(t.universo.vazio(16, 21));
    marcar(universoEl(alvo), faixa(1, 10));
    expect(texto(alvo)).toContain(t.universo.faltam(6, 16));
    expect(botao(alvo, t.calcular)!.disabled).toBe(true);
    marcar(universoEl(alvo), faixa(11, 16));
    expect(botao(alvo, t.calcular)!.disabled).toBe(false);
  });

  it('bloqueia a 22ª dezena e avisa do limite', () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 21));
    expect(bola(universoEl(alvo), 22).disabled).toBe(true);
    expect(texto(alvo)).toContain(t.universo.limite(21));
    expect(texto(alvo)).toContain(t.universo.contador(21));
  });

  it('a cobertura padrão é 14 e a ajuda acompanha a escolha', () => {
    const alvo = montar();
    expect(radio(alvo, '14 pontos').getAttribute('aria-checked')).toBe('true');
    expect(texto(alvo)).toContain(t.cobertura.ajuda(14));
    radio(alvo, '12 pontos').click();
    flushSync();
    expect(radio(alvo, '12 pontos').getAttribute('aria-checked')).toBe('true');
    expect(texto(alvo)).toContain(t.cobertura.ajuda(12));
  });

  it('o hash decide a loteria; outras loterias mostram mensagem e podem voltar para a Lotofácil', () => {
    const alvo = montar('#/conferir?loteria=quina&secao=fechamento');
    expect(texto(alvo)).toContain(t.indisponivel('Quina'));
    expect(alvo.querySelector('.volante')).toBeNull();
    expect(botao(alvo, t.calcular)).toBeUndefined();
    // O aviso de jogo responsável continua.
    expect(texto(alvo)).toContain(textos.avisos.jogoResponsavel);

    botao(alvo, t.irParaLotofacil)!.click();
    flushSync();
    expect(location.hash).toBe('#/conferir?loteria=lotofacil&secao=fechamento');
    expect(universoEl(alvo).querySelectorAll('button[aria-pressed]')).toHaveLength(25);
  });

  it('o seletor de loteria troca sem sujar o histórico e guarda a escolha', () => {
    const alvo = montar();
    radio(alvo, 'Mega-Sena').click();
    flushSync();
    expect(location.hash).toBe('#/conferir?loteria=megasena&secao=fechamento');
    expect(texto(alvo)).toContain(t.indisponivel('Mega-Sena'));
  });
});

describe('Fechamento: cálculo real', () => {
  it('N = 16 e cobertura 14: 1 jogo, cobertura verificada igual à pedida', async () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    await calcular(alvo);
    await vi.waitFor(() => expect(texto(alvo)).toContain(t.resultado.titulo));
    expect(texto(alvo.querySelector('.total'))).toBe('1 jogo');
    const tudo = texto(alvo);
    expect(tudo).toContain(t.resultado.pedida(14));
    expect(tudo).toContain(t.resultado.verificada(14));
    expect(tudo).toContain(t.resultado.igual);
    expect(tudo).toContain(t.resultado.detalheVerificada(14, 16));
    expect(tudo).toContain(t.metodo);
    // O jogo tem 15 das 16 dezenas, formatadas com dois dígitos.
    const dezenas = texto(alvo.querySelector('.jogos .dezenas')).split(' ');
    expect(dezenas).toHaveLength(15);
    expect(dezenas.every((d) => /^\d\d$/.test(d))).toBe(true);
    // Terminou: Calcular voltou e não há mais progresso.
    expect(botao(alvo, t.calcular)!.disabled).toBe(false);
    expect(alvo.querySelector('progress')).toBeNull();
  });

  it('mostra a cobertura REDUZIDA quando as restrições impedem a pedida', async () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 17));
    // 15 dezenas fixas de 17: só um jogo é possível e ele cobre 13 pontos (conta à mão da 9.1).
    marcar(secaoEl(alvo, 'titulo-fixas'), faixa(1, 15));
    expect(texto(alvo)).toContain(textos.fechamento.tela.grupos.fixas.resumo(15));
    await calcular(alvo);
    await vi.waitFor(() => expect(texto(alvo)).toContain(t.resultado.titulo));
    const tudo = texto(alvo);
    expect(texto(alvo.querySelector('.total'))).toBe('1 jogo');
    expect(tudo).toContain(t.resultado.pedida(14));
    expect(tudo).toContain(t.resultado.verificada(13));
    expect(tudo).toContain(t.resultado.reduzida);
    expect(tudo).toContain(textos.fechamento.avisos.coberturaReduzida(14, 13));
    expect(alvo.querySelector('[data-comparacao="reduzida"]')).not.toBeNull();
    // A marca não depende de cor: "!" textual.
    expect(texto(alvo.querySelector('[data-comparacao="reduzida"] .marca'))).toBe('!');
  });

  it('"sem cobertura": dezenas fixas demais deixam o pior caso abaixo de 11', async () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 21));
    // 15 fixas em 21: pior caso 9 pontos (C(15,9) = 5005 sorteios, conta à mão da 9.1).
    marcar(secaoEl(alvo, 'titulo-fixas'), faixa(1, 15));
    await calcular(alvo);
    await vi.waitFor(() => expect(texto(alvo)).toContain(t.resultado.titulo), { timeout: 20000 });
    const tudo = texto(alvo);
    expect(tudo).toContain(t.resultado.verificadaNenhuma);
    expect(tudo).toContain(t.resultado.reduzida);
    expect(tudo).toContain(textos.fechamento.avisos.semCobertura);
    expect(tudo).toContain(t.resultado.detalheNenhuma(9, 54264));
    expect(tudo).not.toContain('Cobertura verificada: 11');
  }, 30000);

  it('editar qualquer escolha apaga o resultado (ele era da escolha anterior)', async () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    await calcular(alvo);
    await vi.waitFor(() => expect(texto(alvo)).toContain(t.resultado.titulo));
    radio(alvo, '13 pontos').click();
    flushSync();
    expect(texto(alvo)).not.toContain(t.resultado.titulo);
    await calcular(alvo);
    await vi.waitFor(() => expect(texto(alvo)).toContain(t.resultado.pedida(13)));
    bola(universoEl(alvo), 16).click();
    flushSync();
    expect(texto(alvo)).not.toContain(t.resultado.titulo);
  });
});

describe('Fechamento: grupos', () => {
  it('tirar uma dezena do universo NÃO apaga fixas nem grupos; só deixam de contar', () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    marcar(secaoEl(alvo, 'titulo-fixas'), [1, 2]);
    expect(texto(alvo)).toContain(t.grupos.fixas.resumo(2));

    const juntos = secaoEl(alvo, 'titulo-juntos');
    marcar(juntos, [3, 4]);
    botao(alvo, t.grupos.juntos.adicionar)!.click();
    flushSync();
    expect(texto(juntos.querySelector('.lista-grupos'))).toContain(
      t.grupos.juntos.descricao('03 04'),
    );

    // Tira a dezena 1 (fixa) e a 4 (do grupo junto): tudo continua guardado.
    bola(universoEl(alvo), 1).click();
    bola(universoEl(alvo), 4).click();
    flushSync();
    expect(texto(alvo)).toContain(t.grupos.fixas.resumo(2));
    expect(texto(juntos.querySelector('.lista-grupos'))).toContain(
      t.grupos.juntos.descricao('03 04'),
    );
    // O grupo avisa, em texto, que não restringe nada; a fixa de fora bloqueia o cálculo.
    expect(texto(juntos)).toContain(t.grupos.situacao.juntoPoucas(1));
    expect(texto(alvo)).toContain(t.grupos.fixas.foraDoUniverso('01'));
    // Voltar a dezena ao universo desfaz o aviso.
    bola(universoEl(alvo), 4).click();
    flushSync();
    expect(texto(juntos)).not.toContain(t.grupos.situacao.juntoPoucas(1));
  });

  it('grupo junto: exige 2 dezenas, lista, remove e vai no pedido', async () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    const juntos = secaoEl(alvo, 'titulo-juntos');
    const adicionar = botao(alvo, t.grupos.juntos.adicionar)!;
    expect(adicionar.disabled).toBe(true);
    expect(texto(juntos)).toContain(t.grupos.minimoJunto);
    marcar(juntos, [5, 6, 7]);
    expect(adicionar.disabled).toBe(false);
    adicionar.click();
    flushSync();
    expect(texto(juntos)).toContain(t.grupos.juntos.descricao('05 06 07'));
    // O rascunho foi limpo.
    expect(juntos.querySelectorAll('button[aria-pressed="true"]')).toHaveLength(0);

    await calcular(alvo);
    await vi.waitFor(() => expect(executar).toHaveBeenCalledTimes(1));
    const pedido = executar.mock.calls[0]![0];
    expect(pedido.universo).toEqual(faixa(1, 16));
    expect(pedido.cobertura).toBe(14);
    expect(pedido.restricoes).toEqual({ juntos: [[5, 6, 7]] });
    await vi.waitFor(() => expect(texto(alvo)).toContain(t.resultado.titulo));

    botao(juntos, t.grupos.remover)!.click();
    flushSync();
    expect(texto(juntos)).toContain(t.grupos.nenhum);
    expect(texto(alvo)).not.toContain(t.resultado.titulo);
  });

  it('grupo limitado: o máximo vai de 0 a tamanho-1 e entra no pedido', async () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    const limitados = secaoEl(alvo, 'titulo-limitados');
    const seletor = limitados.querySelector('select')!;
    expect(seletor.disabled).toBe(true);
    marcar(limitados, [1, 2, 3, 4]);
    expect(seletor.disabled).toBe(false);
    expect(Array.from(seletor.options).map((o) => o.value)).toEqual(['0', '1', '2', '3']);
    seletor.value = '3';
    seletor.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    botao(alvo, t.grupos.limitados.adicionar)!.click();
    flushSync();
    expect(texto(limitados)).toContain(t.grupos.limitados.descricao('01 02 03 04', 3));

    await calcular(alvo);
    await vi.waitFor(() => expect(executar).toHaveBeenCalledTimes(1));
    expect(executar.mock.calls[0]![0].restricoes).toEqual({
      limitados: [{ dezenas: [1, 2, 3, 4], maximo: 3 }],
    });
    await vi.waitFor(() => expect(texto(alvo)).toContain(t.resultado.titulo));
  });

  it('sem universo, os seletores de grupo já oferecem as 25 dezenas, todas marcadas como "fora"', () => {
    const alvo = montar();
    for (const id of ['titulo-fixas', 'titulo-juntos', 'titulo-limitados']) {
      const secao = secaoEl(alvo, id);
      expect(secao.querySelectorAll('button[aria-pressed]')).toHaveLength(25);
      // A marca é texto visível ("fora"), não só cor.
      expect(secao.querySelectorAll('.fora')).toHaveLength(25);
      expect(texto(secao.querySelector('.fora'))).toBe(t.grupos.foraMarca);
    }
    expect(texto(alvo)).toContain(t.grupos.legendaFora);
  });
});

describe('Fechamento: execução, cancelamento e falhas', () => {
  /** Execução que fica pendente até o sinal ser cancelado. */
  function execucaoPendente(): void {
    executar.mockImplementationOnce(
      (_pedido, opcoes) =>
        new Promise((resolver) => {
          opcoes?.aoProgredir?.({ etapa: 'selecionando', fracao: 0.4, jogos: 7 });
          opcoes?.sinal?.addEventListener('abort', () =>
            resolver({ estado: 'cancelado', aviso: textos.fechamento.execucao.cancelado }),
          );
        }),
    );
  }

  it('mostra etapa, percentual e jogos até agora; Cancelar devolve a tela ao estado anterior', async () => {
    execucaoPendente();
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    await calcular(alvo);
    flushSync();
    const esperado = textos.fechamento.execucao.progresso(
      textos.fechamento.execucao.etapas.selecionando,
      40,
      7,
    );
    expect(texto(alvo)).toContain(esperado);
    expect(alvo.querySelector('progress')!.getAttribute('value')).toBe('40');
    // Em cálculo, as escolhas ficam bloqueadas e Calcular some.
    expect(alvo.querySelector('fieldset')!.disabled).toBe(true);
    expect(botao(alvo, t.calcular)).toBeUndefined();

    botao(alvo, textos.fechamento.execucao.cancelar)!.click();
    flushSync();
    expect(botao(alvo, textos.fechamento.execucao.cancelando)!.disabled).toBe(true);
    await vi.waitFor(() => expect(botao(alvo, t.calcular)).toBeDefined());
    expect(texto(alvo)).toContain(textos.fechamento.execucao.cancelado);
    expect(alvo.querySelector('fieldset')!.disabled).toBe(false);
    expect(alvo.querySelector('progress')).toBeNull();
    expect(texto(alvo)).not.toContain(t.resultado.titulo);
    // As escolhas continuam como estavam.
    expect(universoEl(alvo).querySelectorAll('button[aria-pressed="true"]')).toHaveLength(16);
  });

  it('cancelar um recálculo restaura o resultado anterior, sem partes do cancelado', async () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    await calcular(alvo);
    await vi.waitFor(() => expect(texto(alvo)).toContain(t.resultado.titulo));
    execucaoPendente();
    await calcular(alvo);
    flushSync();
    expect(texto(alvo)).not.toContain(t.resultado.titulo); // oculto enquanto calcula
    botao(alvo, textos.fechamento.execucao.cancelar)!.click();
    await vi.waitFor(() => expect(texto(alvo)).toContain(t.resultado.titulo));
    expect(texto(alvo.querySelector('.total'))).toBe('1 jogo');
  });

  it('teto de tempo ou de jogos: aviso de erro e nenhum resultado', async () => {
    executar.mockResolvedValueOnce({
      estado: 'teto',
      motivo: 'tempo',
      aviso: textos.fechamento.execucao.tetoTempo(30),
    });
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    await calcular(alvo);
    await vi.waitFor(() => expect(alvo.querySelector('[role="alert"]')).not.toBeNull());
    expect(texto(alvo.querySelector('[role="alert"]'))).toContain(
      textos.fechamento.execucao.tetoTempo(30),
    );
    expect(texto(alvo)).not.toContain(t.resultado.titulo);
    expect(botao(alvo, t.calcular)!.disabled).toBe(false);
  });

  it('pedido recusado pelo núcleo mostra a mensagem dele', async () => {
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    // 16 fixas não cabem em um jogo de 15.
    marcar(secaoEl(alvo, 'titulo-fixas'), faixa(1, 16));
    await calcular(alvo);
    await vi.waitFor(() => expect(alvo.querySelector('[role="alert"]')).not.toBeNull());
    expect(texto(alvo.querySelector('[role="alert"]'))).toContain(
      textos.fechamento.erros.contraditorias(textos.fechamento.detalhes.fixasDemais(16)),
    );
    expect(texto(alvo)).not.toContain(t.resultado.titulo);
  });

  it('falha inesperada mostra a mensagem genérica, sem vazar detalhes', async () => {
    executar.mockRejectedValueOnce(new Error('detalhe interno'));
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    await calcular(alvo);
    await vi.waitFor(() => expect(alvo.querySelector('[role="alert"]')).not.toBeNull());
    expect(texto(alvo.querySelector('[role="alert"]'))).toContain(
      textos.fechamento.execucao.falhou,
    );
    expect(texto(alvo)).not.toContain('detalhe interno');
  });

  it('erro do núcleo com código usa a própria mensagem', async () => {
    executar.mockRejectedValueOnce(new ErroFechamento('universo', 'Universo ruim.'));
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    await calcular(alvo);
    await vi.waitFor(() => expect(texto(alvo)).toContain('Universo ruim.'));
  });

  it('sair da tela durante o cálculo cancela o sinal', async () => {
    let sinal: AbortSignal | undefined;
    executar.mockImplementationOnce((_p, opcoes) => {
      sinal = opcoes?.sinal;
      return new Promise(() => {});
    });
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    await calcular(alvo);
    expect(sinal?.aborted).toBe(false);
    desmontar();
    expect(sinal?.aborted).toBe(true);
  });
});

describe('Fechamento: lista de jogos', () => {
  it('mostra 100 jogos por vez e permite mostrar mais', async () => {
    executar.mockResolvedValueOnce({ estado: 'concluido', resultado: resultadoFalso(250) });
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 17));
    await calcular(alvo);
    await vi.waitFor(() => expect(alvo.querySelectorAll('.jogos li')).toHaveLength(100));
    expect(texto(alvo.querySelector('.total'))).toBe('250 jogos');
    expect(texto(alvo)).toContain(t.resultado.mostrando(100, 250));
    expect(texto(alvo.querySelector('.jogos li'))).toContain('Jogo 1 01 02 03');

    botao(alvo, t.resultado.mostrarMais)!.click();
    flushSync();
    expect(alvo.querySelectorAll('.jogos li')).toHaveLength(200);
    botao(alvo, t.resultado.mostrarMais)!.click();
    flushSync();
    expect(alvo.querySelectorAll('.jogos li')).toHaveLength(250);
    expect(texto(alvo)).toContain(t.resultado.mostrando(250, 250));
    expect(botao(alvo, t.resultado.mostrarMais)).toBeUndefined();
    await pausa(0);
  });

  it('cobertura verificada maior que a pedida é rotulada como tal', async () => {
    const r = resultadoFalso(1);
    executar.mockResolvedValueOnce({
      estado: 'concluido',
      resultado: {
        ...r,
        coberturaPedida: 11,
        verificacao: { ...r.verificacao, cobertura: 14, piorAcerto: 14 },
      },
    });
    const alvo = montar();
    marcar(universoEl(alvo), faixa(1, 16));
    await calcular(alvo);
    await vi.waitFor(() => expect(texto(alvo)).toContain(t.resultado.acima));
    expect(texto(alvo)).toContain(t.resultado.pedida(11));
    expect(texto(alvo)).toContain(t.resultado.verificada(14));
  });
});
