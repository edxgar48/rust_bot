// Tela Fechamento: sugestão pela Força (9.4) e escolhas guardadas ao trocar de seção. Usa a
// tabela_geral REAL da fixture, conferida contra o JSON cru; sem rede.
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  T1,
  botao,
  botaoSugerir,
  calcular,
  criarFonte,
  desmontar,
  escolherQuantidade,
  faixa,
  marcar,
  montar,
  radio,
  resultadoCom,
  secaoEl,
  seletorSugestao,
  t,
  texto,
  topo,
  universoEl,
  universoMarcado,
  bola,
  type Fonte,
} from '../../testes/apoio-fechamento';
import { ServidorFalso, URL_BASE_TESTE } from '../../testes/servidor-falso';
import { ArmazenamentoEmMemoria } from '../dados/armazenamento';
import { criarCliente } from '../dados/cliente';
import { garantirArquivos } from '../dados/sob-demanda';
import * as nucleo from '../fechamento';
import { textos } from '../lib/textos';
import { limparEstadoFechamento } from './estado-fechamento';

vi.mock('../fechamento', async (original) => {
  const real = await original<typeof import('../fechamento')>();
  return { ...real, executarFechamento: vi.fn(real.executarFechamento) };
});

const executar = vi.mocked(nucleo.executarFechamento);
const executarReal = executar.getMockImplementation()!;
const s = textos.fechamento.tela.sugestao;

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
  vi.restoreAllMocks();
  location.hash = '';
});

/** Espera a tabela chegar (o botão de sugerir habilita). */
async function aguardarTabela(alvo: HTMLElement): Promise<void> {
  await vi.waitFor(() => expect(botaoSugerir(alvo).disabled).toBe(false));
}

describe('Fechamento: sugestão pela Força (9.4)', () => {
  it('mostra a explicação, o texto de não-previsão e nenhuma palavra proibida', async () => {
    const alvo = montar(servidor);
    const tudo = texto(alvo);
    expect(tudo).toContain(s.titulo);
    expect(tudo).toContain(s.explicacao);
    expect(tudo).toContain(s.naoPreve);
    expect(tudo).toContain('não aumenta a chance de acertar o sorteio');
    expect(tudo).not.toMatch(/garant/i);
    await aguardarTabela(alvo);
  });

  it('enquanto a tabela carrega, o botão fica indisponível e a tela diz que está carregando', async () => {
    const alvo = montar(servidor, {
      fonte: { lerCache: async () => null, garantir: () => new Promise(() => undefined) },
    });
    await vi.waitFor(() => expect(texto(alvo)).toContain(s.carregando));
    expect(botaoSugerir(alvo).disabled).toBe(true);
    expect(seletorSugestao(alvo).disabled).toBe(true);
  });

  it('com a tabela: marca as 18 mais bem posicionadas (conferido no JSON) e anuncia', async () => {
    const alvo = montar(servidor);
    await aguardarTabela(alvo);
    expect(texto(alvo)).toContain('Próximo concurso 3804, com dados até o 3803');
    expect(texto(botaoSugerir(alvo))).toBe(s.botao(18));
    botaoSugerir(alvo).click();
    flushSync();
    expect(universoMarcado(alvo)).toEqual(topo(18));
    expect(texto(alvo)).toContain(s.aplicada(18, 3804));
    expect(texto(alvo)).toContain(t.universo.contador(18));
    // Pode calcular direto: o universo é válido.
    expect(botao(alvo, t.calcular)!.disabled).toBe(false);
  });

  it('a quantidade é editável de 16 a 21 e muda a sugestão', async () => {
    const alvo = montar(servidor);
    await aguardarTabela(alvo);
    expect(Array.from(seletorSugestao(alvo).options).map((o) => o.value)).toEqual([
      '16',
      '17',
      '18',
      '19',
      '20',
      '21',
    ]);
    expect(seletorSugestao(alvo).value).toBe('18');
    for (const n of [16, 21, 19]) {
      escolherQuantidade(alvo, n);
      expect(texto(botaoSugerir(alvo))).toBe(s.botao(n));
      botaoSugerir(alvo).click();
      flushSync();
      expect(universoMarcado(alvo)).toEqual(topo(n));
    }
  });

  it('a sugestão troca o universo anterior e preserva as fixas; a que ficou fora é avisada', async () => {
    const alvo = montar(servidor);
    marcar(universoEl(alvo), faixa(1, 21));
    marcar(secaoEl(alvo, 'titulo-fixas'), [1, 2]);
    await aguardarTabela(alvo);
    escolherQuantidade(alvo, 16);
    botaoSugerir(alvo).click();
    flushSync();
    const novo = topo(16);
    expect(universoMarcado(alvo)).toEqual(novo);
    // Decisão do usuário 2026-11-25: mudar o universo não apaga as fixas.
    expect(texto(alvo)).toContain(t.grupos.fixas.resumo(2));
    const fora = [1, 2].filter((d) => !novo.includes(d));
    if (fora.length > 0) {
      expect(texto(alvo)).toContain(
        t.grupos.fixas.foraDoUniverso(fora.map((d) => String(d).padStart(2, '0')).join(' ')),
      );
      expect(botao(alvo, t.calcular)!.disabled).toBe(true);
    }
  });

  it('depois de sugerir, lista os grupos de evidência do universo e eles viram grupos comuns', async () => {
    const alvo = montar(servidor);
    await aguardarTabela(alvo);
    expect(alvo.querySelector('#titulo-grupos-evidencia')).toBeNull(); // só depois de sugerir
    botaoSugerir(alvo).click();
    flushSync();
    const lista = alvo.querySelector('#titulo-grupos-evidencia')!.parentElement!;
    // Fixture, top 18: Fraca · viés = 08 25 (máx. sugerido 1) e Fraca · acaso com 8 dezenas.
    expect(texto(lista)).toContain(s.grupos.item('Fraca · viés', '08 25'));
    expect(texto(lista)).toContain(s.grupos.item('Fraca · acaso', '03 04 05 09 12 15 18 19'));
    // 11 (muito fraca, viés) e 16 (forte, viés) estão sozinhos: não viram grupo.
    expect(texto(lista)).not.toContain('Forte · viés');

    const junto = lista.querySelector<HTMLButtonElement>(
      `button[aria-label="${s.grupos.rotuloAcao(s.grupos.usarJunto, 'Fraca · viés')}"]`,
    )!;
    junto.click();
    flushSync();
    expect(texto(secaoEl(alvo, 'titulo-juntos').querySelector('.lista-grupos'))).toContain(
      t.grupos.juntos.descricao('08 25'),
    );
    expect(junto.disabled).toBe(true);
    expect(texto(junto)).toBe(s.grupos.jaJunto);

    lista
      .querySelector<HTMLButtonElement>(
        `button[aria-label="${s.grupos.rotuloAcao(s.grupos.usarLimitado(7), 'Fraca · acaso')}"]`,
      )!
      .click();
    flushSync();
    expect(texto(secaoEl(alvo, 'titulo-limitados').querySelector('.lista-grupos'))).toContain(
      t.grupos.limitados.descricao('03 04 05 09 12 15 18 19', 7),
    );

    // Vai para o cálculo como qualquer outro grupo.
    executar.mockResolvedValueOnce({
      estado: 'concluido',
      resultado: resultadoCom([faixa(1, 15)]),
    });
    await calcular(alvo);
    await vi.waitFor(() => expect(executar).toHaveBeenCalledTimes(1));
    const pedido = executar.mock.calls[0]![0];
    expect(pedido.universo).toEqual(topo(18));
    expect(pedido.restricoes).toEqual({
      juntos: [[8, 25]],
      limitados: [{ dezenas: [3, 4, 5, 9, 12, 15, 18, 19], maximo: 7 }],
    });
  });

  it('tudo continua editável: tirar uma dezena do universo atualiza grupos e mensagem', async () => {
    const alvo = montar(servidor);
    await aguardarTabela(alvo);
    botaoSugerir(alvo).click();
    flushSync();
    bola(universoEl(alvo), 8).click(); // sai a dezena 8: "Fraca · viés" fica só com a 25
    flushSync();
    const lista = () => alvo.querySelector('#titulo-grupos-evidencia')!.parentElement!;
    expect(texto(lista())).not.toContain('Fraca · viés');
    expect(universoMarcado(alvo)).toHaveLength(17);
    // A mensagem "marcadas pela posição" não vale mais para o universo editado.
    expect(texto(alvo)).not.toContain(s.aplicada(18, 3804));
    bola(universoEl(alvo), 8).click();
    flushSync();
    expect(texto(lista())).toContain('Fraca · viés');
  });

  it('Limpar universo esconde os grupos sugeridos', async () => {
    const alvo = montar(servidor);
    await aguardarTabela(alvo);
    botaoSugerir(alvo).click();
    flushSync();
    botao(alvo, t.universo.limpar)!.click();
    flushSync();
    expect(universoMarcado(alvo)).toEqual([]);
    expect(alvo.querySelector('#titulo-grupos-evidencia')).toBeNull();
  });

  it('só usa a tabela_geral: nenhum outro arquivo de dados é baixado', async () => {
    const alvo = montar(servidor);
    await aguardarTabela(alvo);
    botaoSugerir(alvo).click();
    flushSync();
    expect(servidor.pedidosDeDados()).toEqual(['lotofacil/tabela_geral.json']);
  });

  it('sem a tabela (arquivo fora do ar e cache vazio): botão indisponível, texto explica, tela segue manual', async () => {
    servidor.com500.add('lotofacil/tabela_geral.json');
    const alvo = montar(servidor);
    await vi.waitFor(() => expect(texto(alvo)).toContain(s.indisponivel));
    expect(botaoSugerir(alvo).disabled).toBe(true);
    expect(seletorSugestao(alvo).disabled).toBe(true);
    expect(botao(alvo, s.tentarDeNovo)).toBeDefined();
    // O fechamento manual funciona normalmente.
    marcar(universoEl(alvo), faixa(1, 16));
    await calcular(alvo);
    await vi.waitFor(() => expect(texto(alvo)).toContain(t.resultado.titulo));
    expect(texto(alvo.querySelector('.total'))).toBe('1 jogo');
  });

  it('sem rede e sem nada guardado: mesma coisa, e "Tentar de novo" funciona quando a rede volta', async () => {
    let rede = false;
    const cliente = criarCliente({
      urlBase: URL_BASE_TESTE,
      fetch: async (url, init) => {
        if (!rede) throw new TypeError('Failed to fetch');
        return servidor.fetch(url, init);
      },
      armazenamento: new ArmazenamentoEmMemoria(),
      agora: () => T1,
    });
    const fonte: Fonte = {
      lerCache: (o) => cliente.lerCache(o),
      garantir: (o) => garantirArquivos(cliente, o),
    };
    const alvo = montar(servidor, { fonte });
    await vi.waitFor(() => expect(texto(alvo)).toContain(s.indisponivel));
    expect(botaoSugerir(alvo).disabled).toBe(true);
    rede = true;
    botao(alvo, s.tentarDeNovo)!.click();
    await aguardarTabela(alvo);
    expect(texto(alvo)).not.toContain(s.indisponivel);
  });

  it('com a tabela já guardada e sem rede: usa o cache e continua disponível', async () => {
    const arm = new ArmazenamentoEmMemoria();
    await criarFonte(servidor, arm).garantir({
      arquivos: ['tabela_geral'],
      loterias: ['lotofacil'],
    });
    servidor.com500.add('lotofacil/tabela_geral.json');
    servidor.com500.add('index.json');
    const alvo = montar(servidor, { fonte: criarFonte(servidor, arm) });
    await aguardarTabela(alvo);
    botaoSugerir(alvo).click();
    flushSync();
    expect(universoMarcado(alvo)).toEqual(topo(18));
  });

  it('outras loterias não mostram a sugestão', () => {
    const alvo = montar(servidor, { hash: '#/conferir?loteria=quina&secao=fechamento' });
    expect(texto(alvo)).not.toContain(s.titulo);
  });
});

describe('Fechamento: escolhas guardadas ao trocar de seção', () => {
  it('universo, cobertura, fixas e grupos voltam como estavam; o resultado não', async () => {
    const alvo = montar(servidor);
    marcar(universoEl(alvo), faixa(1, 17));
    radio(alvo, '12 pontos').click();
    flushSync();
    marcar(secaoEl(alvo, 'titulo-fixas'), [1, 2]);
    marcar(secaoEl(alvo, 'titulo-juntos'), [3, 4]);
    botao(alvo, t.grupos.juntos.adicionar)!.click();
    flushSync();
    marcar(secaoEl(alvo, 'titulo-limitados'), [5, 6, 7]);
    botao(alvo, t.grupos.limitados.adicionar)!.click();
    flushSync();
    await calcular(alvo);
    await vi.waitFor(() => expect(texto(alvo)).toContain(t.resultado.titulo));

    desmontar(); // trocar de seção desmonta a tela
    const volta = montar(servidor);
    expect(universoMarcado(volta)).toEqual(faixa(1, 17));
    expect(radio(volta, '12 pontos').getAttribute('aria-checked')).toBe('true');
    expect(texto(volta)).toContain(t.grupos.fixas.resumo(2));
    expect(texto(secaoEl(volta, 'titulo-juntos'))).toContain(t.grupos.juntos.descricao('03 04'));
    expect(texto(secaoEl(volta, 'titulo-limitados'))).toContain(
      t.grupos.limitados.descricao('05 06 07', 1),
    );
    expect(texto(volta)).not.toContain(t.resultado.titulo);
    expect(botao(volta, t.calcular)!.disabled).toBe(false);
  });

  it('a quantidade da sugestão e os grupos de evidência também voltam', async () => {
    const alvo = montar(servidor);
    await aguardarTabela(alvo);
    escolherQuantidade(alvo, 20);
    botaoSugerir(alvo).click();
    flushSync();
    desmontar();

    const volta = montar(servidor);
    expect(universoMarcado(volta)).toEqual(topo(20));
    expect(seletorSugestao(volta).value).toBe('20');
    await vi.waitFor(() => expect(volta.querySelector('#titulo-grupos-evidencia')).not.toBeNull());
  });

  it('Limpar universo também limpa o que será lembrado', () => {
    const alvo = montar(servidor);
    marcar(universoEl(alvo), faixa(1, 16));
    botao(alvo, t.universo.limpar)!.click();
    flushSync();
    desmontar();
    expect(universoMarcado(montar(servidor))).toEqual([]);
  });

  it('é só da sessão: sem nada guardado a tela começa vazia e com cobertura 14', () => {
    const alvo = montar(servidor);
    expect(universoMarcado(alvo)).toEqual([]);
    expect(radio(alvo, '14 pontos').getAttribute('aria-checked')).toBe('true');
  });
});
