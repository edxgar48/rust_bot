// Tela Fechamento: regra Moldura e miolo (9.7). Histórico REAL da fixture (percentual conferido
// contra contagem independente), cálculo real do núcleo, persistência e .txt. Sem rede.
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  alertas,
  botao,
  calcular,
  criarFonte,
  desmontar,
  faixa,
  historicoCru,
  marcar,
  montar,
  secaoEl,
  t,
  texto,
  universoEl,
} from '../../testes/apoio-fechamento';
import { ServidorFalso } from '../../testes/servidor-falso';
import { ArmazenamentoEmMemoria } from '../dados/armazenamento';
import * as nucleo from '../fechamento';
import { RepositorioEmMemoria } from '../jogos/repositorio';
import { textos } from '../lib/textos';
import { lerEstadoFechamento, limparEstadoFechamento } from './estado-fechamento';

vi.mock('../fechamento', async (original) => {
  const real = await original<typeof import('../fechamento')>();
  return { ...real, executarFechamento: vi.fn(real.executarFechamento) };
});

const executar = vi.mocked(nucleo.executarFechamento);
const executarReal = executar.getMockImplementation()!;
const r = t.regra;

let servidor = new ServidorFalso();

beforeEach(() => {
  localStorage.clear();
  limparEstadoFechamento();
  servidor = new ServidorFalso();
  executar.mockImplementation(executarReal);
});

afterEach(() => {
  desmontar();
  limparEstadoFechamento();
  vi.useRealTimers();
  vi.restoreAllMocks();
  location.hash = '';
});

const BORDA = new Set([1, 2, 3, 4, 5, 6, 10, 11, 15, 16, 20, 21, 22, 23, 24, 25]);

/** Concursos do histórico real cuja moldura teve de `min` a `max` dezenas (conta independente). */
function dentroDaFaixa(min: number, max: number): number {
  return historicoCru.concursos.filter(([, , dezenas]) => {
    const k = dezenas.filter((d) => BORDA.has(d)).length;
    return k >= min && k <= max;
  }).length;
}

function porcento(dentro: number, total: number): string {
  return ((dentro / total) * 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

const caixaUsar = (alvo: ParentNode) =>
  alvo.querySelector<HTMLInputElement>('input[type="checkbox"]')!;

function ligar(alvo: HTMLElement): void {
  caixaUsar(alvo).click();
  flushSync();
}

function seletor(alvo: ParentNode, rotulo: string): HTMLSelectElement {
  const campo = Array.from(alvo.querySelectorAll('label.campo')).find(
    (l) => texto(l.querySelector('span')) === rotulo,
  );
  return campo!.querySelector('select')!;
}

function escolher(alvo: ParentNode, rotulo: string, valor: number): void {
  const s = seletor(alvo, rotulo);
  s.value = String(valor);
  s.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

async function comHistorico(): Promise<HTMLElement> {
  const arm = new ArmazenamentoEmMemoria();
  await criarFonte(servidor, arm).garantir({ arquivos: ['historico'], loterias: ['lotofacil'] });
  return montar(servidor, { fonte: criarFonte(servidor, arm) });
}

describe('Fechamento: regra Moldura e miolo, formulário', () => {
  it('vem desligada; ligada mostra moldura, miolo e o padrão 9 a 10 (miolo 5 a 6), editáveis', () => {
    const alvo = montar(servidor);
    expect(caixaUsar(alvo).checked).toBe(false);
    expect(alvo.querySelector('.faixas')).toBeNull();
    ligar(alvo);
    const tudo = texto(alvo.querySelector('.faixas'));
    expect(tudo).toContain(r.moldura('01 02 03 04 05 06 10 11 15 16 20 21 22 23 24 25'));
    expect(tudo).toContain(r.miolo('07 08 09 12 13 14 17 18 19'));
    expect(seletor(alvo, r.rotuloMolduraMinimo).value).toBe('9');
    expect(seletor(alvo, r.rotuloMolduraMaximo).value).toBe('10');
    expect(seletor(alvo, r.rotuloMioloMinimo).value).toBe('5');
    expect(seletor(alvo, r.rotuloMioloMaximo).value).toBe('6');
  });

  it('editar a moldura move o miolo (15 - m) e editar o miolo move a moldura', () => {
    const alvo = montar(servidor);
    ligar(alvo);
    escolher(alvo, r.rotuloMolduraMinimo, 8);
    escolher(alvo, r.rotuloMolduraMaximo, 11);
    expect(seletor(alvo, r.rotuloMioloMinimo).value).toBe('4');
    expect(seletor(alvo, r.rotuloMioloMaximo).value).toBe('7');
    escolher(alvo, r.rotuloMioloMinimo, 3);
    escolher(alvo, r.rotuloMioloMaximo, 7);
    expect(seletor(alvo, r.rotuloMolduraMaximo).value).toBe('12');
    expect(seletor(alvo, r.rotuloMolduraMinimo).value).toBe('8');
  });

  it('sem a palavra proibida nem promessa de previsão', () => {
    const alvo = montar(servidor);
    ligar(alvo);
    const tudo = texto(alvo);
    expect(tudo).not.toMatch(/garant/i);
    expect(tudo).toContain('cobertura');
  });
});

describe('Fechamento: regra Moldura e miolo, viabilidade', () => {
  it('com o universo escolhido, mostra de quantas dezenas da moldura cada jogo terá', () => {
    const alvo = montar(servidor);
    marcar(universoEl(alvo), faixa(1, 21));
    ligar(alvo);
    expect(texto(alvo.querySelector('.estado-regra'))).toBe(r.resumoUniverso(9, 10));
    escolher(alvo, r.rotuloMolduraMinimo, 10);
    escolher(alvo, r.rotuloMolduraMaximo, 10);
    expect(texto(alvo.querySelector('.estado-regra'))).toBe(r.resumoUniverso(10, 10));
  });

  it('faixa que não cabe no universo: aviso com mensagem em português; Calcular recusa', async () => {
    const alvo = montar(servidor);
    marcar(universoEl(alvo), faixa(1, 16));
    ligar(alvo);
    escolher(alvo, r.rotuloMolduraMinimo, 11);
    escolher(alvo, r.rotuloMolduraMaximo, 12);
    expect(alertas(alvo.querySelector('.estado-regra')!)[0]).toContain('a faixa de 11 a 12');
    await calcular(alvo);
    await vi.waitFor(() =>
      expect(alertas(alvo).join(' ')).toContain('As restrições se contradizem'),
    );
    expect(alvo.querySelector('.total')).toBeNull();
  });

  it('mínimo maior que o máximo: aviso e erro do núcleo, sem resultado', async () => {
    const alvo = montar(servidor);
    marcar(universoEl(alvo), faixa(1, 18));
    ligar(alvo);
    escolher(alvo, r.rotuloMolduraMinimo, 12);
    escolher(alvo, r.rotuloMolduraMaximo, 9);
    expect(texto(alvo.querySelector('.estado-regra'))).toContain('o mínimo (12) é maior');
    await calcular(alvo);
    await vi.waitFor(() => expect(alertas(alvo).join(' ')).toContain('o mínimo (12) é maior'));
  });

  it('universo com poucas dezenas da moldura: a faixa padrão não cabe e a tela avisa', () => {
    // Miolo inteiro (9) e só 7 da moldura: um jogo de 15 tem no máximo 7 da moldura.
    const alvo = montar(servidor);
    marcar(universoEl(alvo), [7, 8, 9, 12, 13, 14, 17, 18, 19, 1, 2, 3, 4, 5, 6, 10]);
    ligar(alvo);
    expect(alertas(alvo.querySelector('.estado-regra')!)).toHaveLength(1);
  });
});

describe('Fechamento: regra Moldura e miolo, percentual histórico', () => {
  it('com o histórico em cache: mostra o percentual, igual à contagem independente', async () => {
    const alvo = await comHistorico();
    ligar(alvo);
    const total = historicoCru.concursos.length;
    const dentro = dentroDaFaixa(9, 10);
    const esperado = r.historico.percentual(porcento(dentro, total), dentro, total);
    await vi.waitFor(() =>
      expect(texto(secaoEl(alvo, 'titulo-regra-historico'))).toContain(esperado),
    );
    // Segue a edição da faixa.
    escolher(alvo, r.rotuloMolduraMinimo, 8);
    escolher(alvo, r.rotuloMolduraMaximo, 11);
    const dentro2 = dentroDaFaixa(8, 11);
    expect(texto(secaoEl(alvo, 'titulo-regra-historico'))).toContain(
      r.historico.percentual(porcento(dentro2, total), dentro2, total),
    );
  });

  it('o texto descreve o passado e não sugere previsão', async () => {
    const alvo = await comHistorico();
    ligar(alvo);
    await vi.waitFor(() => expect(texto(secaoEl(alvo, 'titulo-regra-historico'))).toContain('Em '));
    const bloco = texto(secaoEl(alvo, 'titulo-regra-historico'));
    expect(bloco).toContain('descreve o passado');
    expect(bloco).toContain('não indica o que sai no próximo sorteio');
    expect(bloco).not.toMatch(/garant|vai sair|prev(i|ê)/i);
  });

  it('sem histórico guardado: omite o percentual e explica; a regra continua valendo', async () => {
    const alvo = montar(servidor);
    ligar(alvo);
    await vi.waitFor(() =>
      expect(texto(secaoEl(alvo, 'titulo-regra-historico'))).toContain(r.historico.semHistorico),
    );
    expect(texto(alvo)).not.toContain('dos concursos já sorteados');
    // Nada foi pedido à rede por causa disso.
    expect(servidor.pedidosDeDados()).not.toContain('lotofacil/historico.json');
    marcar(universoEl(alvo), faixa(1, 18));
    expect(botao(alvo, t.calcular)!.disabled).toBe(false);
  });

  it('o botão baixa o histórico (só a pedido) e então mostra o percentual', async () => {
    const alvo = montar(servidor);
    ligar(alvo);
    await vi.waitFor(() => expect(botao(alvo, r.historico.baixar)).toBeDefined());
    expect(servidor.pedidosDeDados()).not.toContain('lotofacil/historico.json');
    botao(alvo, r.historico.baixar)!.click();
    flushSync();
    const total = historicoCru.concursos.length;
    const dentro = dentroDaFaixa(9, 10);
    await vi.waitFor(() =>
      expect(texto(secaoEl(alvo, 'titulo-regra-historico'))).toContain(
        r.historico.percentual(porcento(dentro, total), dentro, total),
      ),
    );
    expect(servidor.pedidosDeDados()).toContain('lotofacil/historico.json');
    expect(botao(alvo, r.historico.baixar)).toBeUndefined();
  });

  it('se o download falha: mensagem, botão para tentar de novo e a regra segue valendo', async () => {
    servidor.com500.add('lotofacil/historico.json');
    const alvo = montar(servidor);
    ligar(alvo);
    await vi.waitFor(() => expect(botao(alvo, r.historico.baixar)).toBeDefined());
    botao(alvo, r.historico.baixar)!.click();
    flushSync();
    await vi.waitFor(() =>
      expect(texto(secaoEl(alvo, 'titulo-regra-historico'))).toContain(r.historico.falhou),
    );
    expect(botao(alvo, r.historico.baixar)!.disabled).toBe(false);
    marcar(universoEl(alvo), faixa(1, 18));
    expect(botao(alvo, t.calcular)!.disabled).toBe(false);
  });

  it('com mínimo maior que o máximo não mostra percentual', async () => {
    const alvo = await comHistorico();
    ligar(alvo);
    escolher(alvo, r.rotuloMolduraMinimo, 12);
    escolher(alvo, r.rotuloMolduraMaximo, 9);
    expect(texto(secaoEl(alvo, 'titulo-regra-historico'))).not.toContain('Em ');
  });
});

describe('Fechamento: regra Moldura e miolo, cálculo e saída', () => {
  it('o pedido vai com a faixa (moldura, mínimo e máximo); desligada, sem faixa', async () => {
    const alvo = montar(servidor);
    marcar(universoEl(alvo), faixa(1, 18));
    await calcular(alvo);
    await vi.waitFor(() => expect(alvo.querySelector('.total')).not.toBeNull());
    expect(executar.mock.calls[0]![0].restricoes?.faixas).toBeUndefined();

    ligar(alvo);
    expect(alvo.querySelector('.total')).toBeNull(); // mudar a regra apaga o resultado antigo
    await calcular(alvo);
    await vi.waitFor(() => expect(alvo.querySelector('.total')).not.toBeNull());
    expect(executar.mock.calls[1]![0].restricoes?.faixas).toEqual([
      {
        dezenas: [1, 2, 3, 4, 5, 6, 10, 11, 15, 16, 20, 21, 22, 23, 24, 25],
        minimo: 9,
        maximo: 10,
      },
    ]);
  });

  it('resultado real: todos os jogos listados respeitam a faixa e a regra aparece no resultado', async () => {
    const alvo = montar(servidor);
    marcar(universoEl(alvo), faixa(1, 18));
    ligar(alvo);
    await calcular(alvo);
    await vi.waitFor(() => expect(alvo.querySelector('.total')).not.toBeNull());
    const jogos = Array.from(alvo.querySelectorAll('.jogos .dezenas')).map((e) =>
      texto(e).split(' ').map(Number),
    );
    expect(jogos.length).toBeGreaterThan(0);
    for (const jogo of jogos) {
      const k = jogo.filter((d) => BORDA.has(d)).length;
      expect(k >= 9 && k <= 10).toBe(true);
    }
    expect(texto(alvo)).toContain(
      textos.fechamento.tela.resultado.regraAplicada(
        'Moldura de 9 a 10 dezenas por jogo (miolo de 5 a 6)',
      ),
    );
    expect(texto(alvo)).toContain('Cobertura verificada');
  });

  it('os jogos salvos em Meus jogos já respeitam a regra', async () => {
    const repo = new RepositorioEmMemoria();
    const alvo = montar(servidor, { jogos: repo });
    marcar(universoEl(alvo), faixa(1, 18));
    ligar(alvo);
    await calcular(alvo);
    await vi.waitFor(() => expect(alvo.querySelector('.total')).not.toBeNull());
    const total = alvo.querySelectorAll('.jogos li').length;
    botao(alvo, textos.fechamento.saida.salvar.botao(total))!.click();
    await vi.waitFor(() =>
      expect(botao(alvo, textos.fechamento.saida.salvar.confirmar)).toBeDefined(),
    );
    botao(alvo, textos.fechamento.saida.salvar.confirmar)!.click();
    await vi.waitFor(async () => expect((await repo.listar()).length).toBe(total));
    for (const jogo of await repo.listar()) {
      const k = jogo.dezenas.filter((d) => BORDA.has(d)).length;
      expect(k >= 9 && k <= 10).toBe(true);
    }
  });

  it('o .txt exportado leva a linha "# regra: ..." (e não leva sem a regra)', async () => {
    const blobs: Blob[] = [];
    URL.createObjectURL = vi.fn((b: Blob | MediaSource) => {
      blobs.push(b as Blob);
      return 'blob:teste';
    });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    const alvo = montar(servidor);
    marcar(universoEl(alvo), faixa(1, 18));
    ligar(alvo);
    await calcular(alvo);
    await vi.waitFor(() => expect(alvo.querySelector('.total')).not.toBeNull());
    botao(alvo, textos.fechamento.saida.exportar.botao)!.click();
    await vi.waitFor(() => expect(blobs).toHaveLength(1));
    const com = await blobs[0]!.text();
    expect(com).toContain('# regra: Moldura de 9 a 10 dezenas por jogo (miolo de 5 a 6)\n');
    expect(com.split('\n').filter((l) => l.startsWith('# regra'))).toHaveLength(1);

    // Desligar a regra e recalcular: o arquivo novo volta a não ter a linha.
    ligar(alvo);
    await calcular(alvo);
    await vi.waitFor(() => expect(alvo.querySelector('.total')).not.toBeNull());
    botao(alvo, textos.fechamento.saida.exportar.botao)!.click();
    await vi.waitFor(() => expect(blobs).toHaveLength(2));
    expect(await blobs[1]!.text()).not.toContain('# regra');
  });
});

describe('Fechamento: regra Moldura e miolo, persistência', () => {
  it('a regra e a faixa sobrevivem a trocar de seção (desmontar e montar de novo)', () => {
    let alvo = montar(servidor);
    ligar(alvo);
    escolher(alvo, r.rotuloMolduraMinimo, 8);
    escolher(alvo, r.rotuloMolduraMaximo, 12);
    expect(lerEstadoFechamento()!.regra).toEqual({ ativa: true, minimo: 8, maximo: 12 });
    desmontar();

    alvo = montar(servidor);
    expect(caixaUsar(alvo).checked).toBe(true);
    expect(seletor(alvo, r.rotuloMolduraMinimo).value).toBe('8');
    expect(seletor(alvo, r.rotuloMolduraMaximo).value).toBe('12');
    expect(seletor(alvo, r.rotuloMioloMinimo).value).toBe('3');
    expect(seletor(alvo, r.rotuloMioloMaximo).value).toBe('7');
  });
});
