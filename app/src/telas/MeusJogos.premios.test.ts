// Meus jogos: resumo de premiação dos jogos salvos contra o resultado atual (o último concurso).
// Concurso SIMULADO (7142 da Quina), sem rede real.
import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServidorFalso, URL_BASE_TESTE } from '../../testes/servidor-falso';
import { abrirComCache } from '../dados/abertura';
import { ArmazenamentoEmMemoria } from '../dados/armazenamento';
import { criarCliente, type OpcoesSincronizacao } from '../dados/cliente';
import { OPCOES_DA_ABERTURA, garantirArquivos } from '../dados/sob-demanda';
import { criarJogo, type JogoSalvo } from '../jogos/jogo';
import { RepositorioEmMemoria } from '../jogos/repositorio';
import MeusJogos from './MeusJogos.svelte';

const T1 = new Date('2026-10-14T12:30:00Z');
const texto = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();

function jogoQuina(id: string, dezenas: number[], nome: string | null = null): JogoSalvo {
  const r = criarJogo({ loteria: 'quina', dezenas, nome }, id, T1);
  if (!r.ok) throw new Error('fixture inválida');
  return r.valor;
}

function ambiente(servidor: ServidorFalso) {
  const c = criarCliente({
    urlBase: URL_BASE_TESTE,
    fetch: servidor.fetch,
    armazenamento: new ArmazenamentoEmMemoria(),
    agora: () => T1,
  });
  return {
    c,
    fonte: {
      lerCache: (o: OpcoesSincronizacao) => c.lerCache(o),
      garantir: (o: OpcoesSincronizacao) => garantirArquivos(c, o),
    },
  };
}

let montado: Record<string, unknown> | null = null;
function montar(repo: RepositorioEmMemoria, fonte: ReturnType<typeof ambiente>['fonte']) {
  const alvo = document.createElement('div');
  document.body.appendChild(alvo);
  montado = mount(MeusJogos as unknown as Component<Record<string, unknown>>, {
    target: alvo,
    props: { jogos: repo, fonte, aoConferir: () => undefined },
  });
  flushSync();
  return alvo;
}

beforeEach(() => {
  localStorage.clear();
  location.hash = '#/conferir?loteria=quina&secao=jogos';
});
afterEach(() => {
  if (montado) void unmount(montado);
  montado = null;
  document.body.innerHTML = '';
  location.hash = '';
});

describe('Meus jogos: resumo de premiação', () => {
  it('agrupa por faixa os jogos premiados no último concurso, com nome e dezenas', async () => {
    const servidor = new ServidorFalso();
    await servidor.publicarConcursoQuina(7142, [1, 18, 40, 41, 42]);
    const { c, fonte } = ambiente(servidor);
    await abrirComCache(
      c,
      () => undefined,
      () => T1,
      OPCOES_DA_ABERTURA,
    );
    const repo = new RepositorioEmMemoria();
    await repo.gravar([
      jogoQuina('a', [1, 2, 3, 4, 18], 'Dois acertos'), // 2 acertos
      jogoQuina('b', [40, 41, 42, 43, 44], 'Três acertos'), // 3 acertos
      jogoQuina('c', [10, 11, 12, 13, 14]), // 0 acertos
    ]);
    const alvo = montar(repo, fonte);
    await vi.waitFor(() => expect(alvo.querySelector('.premios')).not.toBeNull());
    const resumo = alvo.querySelector('.premios') as HTMLElement;
    expect(texto(resumo.querySelector('h4'))).toBe('Jogos premiados no concurso 7142');
    expect(texto(resumo.querySelector('.total'))).toBe('2 dos 3 jogos salvos foram premiados.');
    const faixas = Array.from(resumo.querySelectorAll('.faixas > li')).map(texto);
    expect(faixas).toHaveLength(4); // 5, 4, 3 e 2 acertos
    expect(faixas[0]).toContain('5 acertos 0 jogos');
    expect(faixas[2]).toContain('3 acertos 1 jogo');
    expect(faixas[2]).toContain('Três acertos');
    expect(faixas[2]).toContain('40 41 42 43 44');
    expect(faixas[3]).toContain('2 acertos 1 jogo');
    expect(faixas[3]).toContain('Dois acertos');
    expect(texto(resumo)).not.toContain('10 11 12 13 14');
  });

  it('sem jogos salvos, não há resumo', async () => {
    const servidor = new ServidorFalso();
    await servidor.publicarConcursoQuina(7142, [1, 18, 40, 41, 42]);
    const { c, fonte } = ambiente(servidor);
    await abrirComCache(
      c,
      () => undefined,
      () => T1,
      OPCOES_DA_ABERTURA,
    );
    const alvo = montar(new RepositorioEmMemoria(), fonte);
    await vi.waitFor(() => expect(texto(alvo)).toContain('Nenhum jogo'));
    expect(alvo.querySelector('.premios')).toBeNull();
  });
});
