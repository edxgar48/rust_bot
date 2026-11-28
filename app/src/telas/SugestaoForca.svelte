<script lang="ts">
  import { onMount } from 'svelte';
  import Aviso from '../componentes/Aviso.svelte';
  import Cartao from '../componentes/Cartao.svelte';
  import type { OpcoesSincronizacao, ResultadoCache } from '../dados/cliente';
  import type { ResultadoGarantia } from '../dados/sob-demanda';
  import { UNIVERSO_MAXIMO, UNIVERSO_MINIMO, formatarDezenas } from '../fechamento';
  import { textos } from '../lib/textos';
  import type { SituacaoTela } from './estado-tela';
  import { montarVisaoEvidencia } from './evidencia';
  import { sugerirGrupos, sugerirUniverso } from './sugestao-fechamento';

  interface Props {
    /** O que a tela precisa da sessão de dados (injetável nos testes). */
    fonte: {
      lerCache: (opcoes: OpcoesSincronizacao) => Promise<ResultadoCache | null>;
      garantir: (opcoes: OpcoesSincronizacao) => Promise<ResultadoGarantia>;
    };
    /** Universo marcado agora (os grupos sugeridos só usam dezenas dele). */
    universo: readonly number[];
    /** Fixas marcadas: a sugestão as mantém no universo. */
    fixas: readonly number[];
    juntos: readonly (readonly number[])[];
    limitados: readonly { readonly dezenas: readonly number[] }[];
    /** Cálculo em andamento: nada aqui pode mexer nas escolhas. */
    ocupado?: boolean;
    /** Tamanho do universo a sugerir (16 a 21). */
    quantidade: number;
    /** A sugestão já foi usada: a lista de grupos de evidência fica visível. */
    usada: boolean;
    aoSugerir: (dezenas: readonly number[]) => void;
    aoUsarJunto: (dezenas: readonly number[]) => void;
    aoUsarLimitado: (dezenas: readonly number[], maximo: number) => void;
  }

  let {
    fonte,
    universo,
    fixas,
    juntos,
    limitados,
    ocupado = false,
    quantidade = $bindable(),
    usada = $bindable(),
    aoSugerir,
    aoUsarJunto,
    aoUsarLimitado,
  }: Props = $props();

  const t = textos.fechamento.tela.sugestao;
  const opcoes = Array.from(
    { length: UNIVERSO_MAXIMO - UNIVERSO_MINIMO + 1 },
    (_, i) => UNIVERSO_MINIMO + i,
  );

  // raw: a tabela é só lida; um proxy reativo em cada dezena só custaria tempo.
  let situacao = $state.raw<SituacaoTela | null>(null);
  let sequencia = 0;
  // Universo que a sugestão marcou: a mensagem só vale enquanto o universo continua o mesmo.
  let marcado = $state<{ chave: string; texto: string } | null>(null);

  const visao = $derived(montarVisaoEvidencia('lotofacil', situacao));
  const grupos = $derived(
    visao.tipo === 'conteudo' && usada ? sugerirGrupos(visao.tabela, universo) : [],
  );
  /** Chave do aviso de fixas demais: vale só enquanto universo, fixas e quantidade não mudam. */
  const chaveAtual = (): string => `excede|${universo.join(',')}|${fixas.join(',')}|${quantidade}`;
  const mensagem = $derived(
    marcado !== null && (marcado.chave === universo.join(',') || marcado.chave === chaveAtual())
      ? marcado.texto
      : null,
  );

  /** A tabela vem do cache na hora e só depois é sincronizada (a tela não espera a rede). */
  async function carregar(): Promise<void> {
    const minha = ++sequencia;
    const pedido: OpcoesSincronizacao = { arquivos: ['tabela_geral'], loterias: ['lotofacil'] };
    situacao = null;
    try {
      const cache = await fonte.lerCache(pedido);
      if (minha !== sequencia) return;
      situacao = { cache, sincronizando: true, falha: 'nenhuma' };
      const garantia = await fonte.garantir(pedido);
      if (minha !== sequencia) return;
      situacao = { cache: garantia.cache, sincronizando: false, falha: garantia.falha };
    } catch {
      if (minha !== sequencia) return;
      situacao = { cache: null, sincronizando: false, falha: 'sem_rede' };
    }
  }

  onMount(() => {
    void carregar();
    return () => {
      sequencia++;
    };
  });

  function sugerir(): void {
    if (visao.tipo !== 'conteudo') return;
    const sugestao = sugerirUniverso(visao.tabela, quantidade, fixas);
    if (sugestao === null) return;
    if (sugestao.fixasExcedem) {
      // Não sobrescreve o universo: só avisa, enquanto universo, fixas e quantidade não mudam.
      marcado = {
        chave: chaveAtual(),
        texto: t.fixasExcedem(sugestao.mantidas, quantidade),
      };
      return;
    }
    aoSugerir(sugestao.universo);
    usada = true;
    marcado = {
      chave: sugestao.universo.join(','),
      texto:
        sugestao.mantidas === 0
          ? t.aplicada(sugestao.universo.length, sugestao.concurso)
          : t.aplicadaComFixas(
              sugestao.universo.length,
              sugestao.sugeridas,
              sugestao.mantidas,
              sugestao.concurso,
            ),
    };
  }

  const mesmoConjunto = (a: readonly number[], b: readonly number[]): boolean =>
    a.length === b.length && a.every((d) => b.includes(d));
  const jaJunto = (dezenas: readonly number[]): boolean =>
    juntos.some((g) => mesmoConjunto(g, dezenas));
  const jaLimitado = (dezenas: readonly number[]): boolean =>
    limitados.some((g) => mesmoConjunto(g.dezenas, dezenas));
</script>

<Cartao variante="contorno" titulo={t.titulo}>
  <div class="conteudo">
    <p class="mensagem">{t.explicacao}</p>
    <p class="mensagem">{t.naoPreve}</p>

    {#if visao.tipo === 'carregando'}
      <p class="mensagem" role="status" aria-busy="true">{t.carregando}</p>
    {:else if visao.tipo === 'sem_dados'}
      <Aviso tipo={visao.erro ? 'erro' : 'informativo'}>{t.indisponivel} {visao.texto}</Aviso>
    {:else}
      {#if visao.erro}
        <Aviso tipo="erro">{visao.texto}</Aviso>
      {/if}
      <p class="mensagem">{visao.subtitulo} · {visao.perfilJanela}</p>
    {/if}

    <div class="controles">
      <label class="campo">
        <span>{t.rotuloQuantidade}</span>
        <select
          value={String(quantidade)}
          disabled={ocupado || visao.tipo !== 'conteudo'}
          onchange={(e) => (quantidade = Number(e.currentTarget.value))}
        >
          {#each opcoes as n (n)}
            <option value={String(n)}>{t.opcaoQuantidade(n)}</option>
          {/each}
        </select>
      </label>
      <button
        type="button"
        class="botao principal"
        disabled={ocupado || visao.tipo !== 'conteudo'}
        onclick={sugerir}
      >
        {t.botao(quantidade)}
      </button>
      {#if visao.tipo === 'sem_dados'}
        <button type="button" class="botao" onclick={() => void carregar()}>
          {t.tentarDeNovo}
        </button>
      {/if}
    </div>
    {#if visao.tipo === 'conteudo'}
      <p class="mensagem">{t.substitui}</p>
    {/if}
    <p class="mensagem destaque" role="status">{mensagem ?? ''}</p>

    {#if usada && visao.tipo === 'conteudo'}
      <section class="grupos" aria-labelledby="titulo-grupos-evidencia">
        <h4 id="titulo-grupos-evidencia">{t.grupos.titulo}</h4>
        <p class="mensagem">{t.grupos.ajuda}</p>
        {#if grupos.length === 0}
          <p class="mensagem">{t.grupos.nenhum}</p>
        {:else}
          <ul class="lista-grupos">
            {#each grupos as grupo (grupo.chave)}
              {@const junto = jaJunto(grupo.dezenas)}
              {@const limitado = jaLimitado(grupo.dezenas)}
              <li>
                <span class="descricao">
                  {t.grupos.item(grupo.rotulo, formatarDezenas(grupo.dezenas))}
                </span>
                <div class="acoes">
                  <button
                    type="button"
                    class="botao pequeno"
                    disabled={ocupado || junto}
                    aria-label={t.grupos.rotuloAcao(
                      junto ? t.grupos.jaJunto : t.grupos.usarJunto,
                      grupo.rotulo,
                    )}
                    onclick={() => aoUsarJunto(grupo.dezenas)}
                  >
                    {junto ? t.grupos.jaJunto : t.grupos.usarJunto}
                  </button>
                  <button
                    type="button"
                    class="botao pequeno"
                    disabled={ocupado || limitado}
                    aria-label={t.grupos.rotuloAcao(
                      limitado ? t.grupos.jaLimitado : t.grupos.usarLimitado(grupo.maximoSugerido),
                      grupo.rotulo,
                    )}
                    onclick={() => aoUsarLimitado(grupo.dezenas, grupo.maximoSugerido)}
                  >
                    {limitado ? t.grupos.jaLimitado : t.grupos.usarLimitado(grupo.maximoSugerido)}
                  </button>
                </div>
              </li>
            {/each}
          </ul>
        {/if}
      </section>
    {/if}
  </div>
</Cartao>

<style>
  h4 {
    font: var(--fonte-titulo-m);
  }
  .conteudo {
    display: grid;
    gap: var(--esp-3);
    min-width: 0;
  }
  .mensagem {
    min-width: 0;
    color: var(--cor-texto-var);
    font: var(--fonte-corpo-m);
    overflow-wrap: anywhere;
  }
  .mensagem.destaque {
    color: var(--cor-texto);
    font-weight: 600;
  }
  .mensagem.destaque:empty {
    display: none;
  }
  .controles {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--esp-3);
  }
  .campo {
    display: grid;
    gap: var(--esp-1);
    font: var(--fonte-corpo-m);
  }
  select {
    min-height: var(--alvo-minimo);
    padding: 0 var(--esp-3);
    border: 1px solid var(--cor-contorno);
    border-radius: var(--raio-m);
    background: var(--cor-superficie);
    color: var(--cor-texto);
    font: var(--fonte-rotulo-g);
  }
  select:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
  .grupos {
    display: grid;
    gap: var(--esp-2);
    padding-top: var(--esp-3);
    border-top: 1px solid var(--cor-contorno-var);
  }
  .lista-grupos {
    display: grid;
    gap: var(--esp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .lista-grupos li {
    display: grid;
    gap: var(--esp-2);
    padding: var(--esp-2) var(--esp-3);
    border: 1px solid var(--cor-contorno-var);
    border-radius: var(--raio-m);
    min-width: 0;
  }
  .descricao {
    min-width: 0;
    font: var(--fonte-corpo-m);
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  .acoes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--esp-2);
  }
  .botao {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--esp-2);
    min-height: var(--alvo-minimo);
    padding: 0 var(--esp-4);
    border: 1px solid var(--cor-contorno);
    border-radius: var(--raio-cheio);
    background: transparent;
    color: var(--cor-primaria);
    font: var(--fonte-rotulo-g);
    cursor: pointer;
  }
  .botao.principal {
    border-color: var(--cor-primaria);
    background: var(--cor-primaria);
    color: var(--cor-sobre-primaria);
    font-weight: 700;
  }
  .botao:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
  .botao.principal:disabled {
    background: transparent;
    color: var(--cor-texto-var);
    border-color: var(--cor-contorno);
  }
</style>
