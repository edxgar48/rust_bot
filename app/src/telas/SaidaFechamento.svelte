<script lang="ts">
  import { onMount } from 'svelte';
  import Aviso from '../componentes/Aviso.svelte';
  import type { OpcoesSincronizacao, ResultadoCache } from '../dados/cliente';
  import type { ResultadoGarantia } from '../dados/sob-demanda';
  import {
    nomeDoArquivoFechamento,
    nomeDoJogoSalvo,
    textoDoFechamento,
    type ResultadoFechamento,
  } from '../fechamento';
  import type { RepositorioJogos } from '../jogos/repositorio';
  import {
    MAXIMO_JOGOS_SALVOS,
    pedirArmazenamentoPersistente,
    planejarLote,
    salvarLote,
    type EntradaLote,
    type PlanoLote,
  } from '../jogos/servico';
  import { baixarTexto } from '../lib/download';
  import { hashDosJogos } from '../lib/rotas';
  import { textos } from '../lib/textos';
  import { montarVisaoConferir } from './conferir';
  import { conferirConjunto, type ResumoDoConjunto } from './conferir-conjunto';

  interface Props {
    /** O resultado COMPLETO e já verificado que a tela mostra. */
    resultado: ResultadoFechamento;
    /** Regra de faixa com que o resultado foi gerado (9.7), ou `null`: vai no cabeçalho do .txt. */
    regra?: string | null;
    fonte: {
      lerCache: (opcoes: OpcoesSincronizacao) => Promise<ResultadoCache | null>;
      garantir: (opcoes: OpcoesSincronizacao) => Promise<ResultadoGarantia>;
    };
    /** Meus jogos (banco separado do cache de dados). */
    jogos: RepositorioJogos;
    /** Resumo da conferência contra o histórico (a lista da tela mostra o melhor de cada jogo). */
    resumo: ResumoDoConjunto | null;
  }

  let { resultado, regra = null, fonte, jogos, resumo = $bindable() }: Props = $props();

  const s = textos.fechamento.saida;
  const LOTERIA = 'lotofacil';

  type Mensagem = { tipo: 'ok' | 'info' | 'erro'; texto: string };

  // Salvar em Meus jogos: primeiro mostra quanto cabe (sem gravar), depois confirma.
  let etapa = $state<'nenhuma' | 'verificando' | 'confirmar' | 'salvando'>('nenhuma');
  let plano = $state.raw<PlanoLote | null>(null);
  let lote: readonly EntradaLote[] = [];
  let instante = new Date();
  let statusSalvar = $state<Mensagem | null>(null);
  let salvouAgora = $state(false);
  // Exportar.
  let statusExportar = $state<Mensagem | null>(null);
  // Conferir contra o histórico.
  let conferencia = $state<'nenhuma' | 'carregando' | 'conferindo' | 'pronta' | 'erro'>(
    resumo === null ? 'nenhuma' : 'pronta',
  );
  let progresso = $state({ feitos: 0, total: 0 });
  let erroConferencia = $state<string | null>(null);
  let sequencia = 0;

  const total = $derived(resultado.jogos.length);
  const ocupadoSalvando = $derived(etapa === 'verificando' || etapa === 'salvando');
  const conferindo = $derived(conferencia === 'carregando' || conferencia === 'conferindo');
  const depois = $derived(plano === null ? 0 : plano.guardados + plano.gravaveis);

  onMount(() => () => {
    sequencia++; // sair da tela descarta a conferência em andamento
  });

  /** Último concurso que o app conhece (histórico ou tabela guardados): o jogo salvo nasce conferido até ele. */
  async function ultimoConhecido(): Promise<number | null> {
    try {
      const cache = await fonte.lerCache({
        arquivos: ['historico', 'tabela_geral'],
        loterias: [LOTERIA],
      });
      const dados = cache?.loterias[LOTERIA]?.dados;
      const concursos = dados?.historico?.concursos ?? [];
      const doHistorico =
        concursos.length > 0 ? (concursos[concursos.length - 1]?.[0] ?? null) : null;
      const daTabela = dados?.tabela_geral?.ultimoSorteado ?? null;
      const valores = [doHistorico, daTabela].filter((v): v is number => v !== null);
      return valores.length === 0 ? null : Math.max(...valores);
    } catch {
      return null;
    }
  }

  async function verificarEspaco(): Promise<void> {
    if (etapa !== 'nenhuma') return;
    etapa = 'verificando';
    statusSalvar = null;
    salvouAgora = false;
    try {
      instante = new Date();
      lote = resultado.jogos.map((dezenas, i) => ({
        dezenas,
        nome: nomeDoJogoSalvo(instante, i + 1),
      }));
      const p = await planejarLote(jogos, LOTERIA, lote);
      if (p.novos.length === 0) {
        statusSalvar = { tipo: 'info', texto: s.salvar.nenhumNovo(total) };
        etapa = 'nenhuma';
        return;
      }
      plano = p;
      etapa = 'confirmar';
    } catch {
      statusSalvar = { tipo: 'erro', texto: s.salvar.falhou };
      etapa = 'nenhuma';
    }
  }

  function cancelarSalvar(): void {
    etapa = 'nenhuma';
    plano = null;
  }

  async function salvar(aceitarParcial: boolean): Promise<void> {
    if (etapa !== 'confirmar') return;
    etapa = 'salvando';
    try {
      const r = await salvarLote(jogos, LOTERIA, lote, {
        aceitarParcial,
        conferidoAte: await ultimoConhecido(),
        agora: instante,
      });
      if (r.tipo === 'excede') {
        // O espaço mudou entre o aviso e a gravação: nada foi gravado.
        statusSalvar = { tipo: 'erro', texto: s.salvar.mudouEspaco };
      } else {
        salvouAgora = r.gravados > 0;
        const partes = [s.salvar.salvo(r.gravados, r.primeiroNome ?? '', r.ultimoNome ?? '')];
        if (r.sobraram > 0) partes.push(s.salvar.salvoParcial(r.sobraram));
        statusSalvar = { tipo: 'ok', texto: partes.join(' ') };
        // Melhor esforço: pede ao navegador para não apagar os jogos sem avisar. Não bloqueia nada.
        if (r.primeiro) void pedirArmazenamentoPersistente();
        if (jogos.aviso) {
          statusSalvar = { tipo: 'erro', texto: textos.conferir.salvar.volatil };
        }
      }
    } catch {
      statusSalvar = { tipo: 'erro', texto: s.salvar.falhou };
    } finally {
      etapa = 'nenhuma';
      plano = null;
    }
  }

  function exportar(): void {
    const agora = new Date();
    const nome = nomeDoArquivoFechamento(agora);
    const ok = baixarTexto(nome, textoDoFechamento(resultado, agora, regra), 'text/plain');
    statusExportar = ok
      ? { tipo: 'ok', texto: s.exportar.baixado(nome, total) }
      : { tipo: 'erro', texto: s.exportar.falhou };
  }

  async function conferir(): Promise<void> {
    if (conferindo) return;
    const minha = ++sequencia;
    conferencia = 'carregando';
    erroConferencia = null;
    resumo = null;
    const falhar = (texto: string): void => {
      conferencia = 'erro';
      erroConferencia = texto;
    };
    try {
      const garantia = await fonte.garantir({ arquivos: ['historico'], loterias: [LOTERIA] });
      if (minha !== sequencia) return;
      // Mesma visão da tela Conferir jogo: dados ausentes ou recusados viram o texto dela.
      const visao = montarVisaoConferir(LOTERIA, {
        cache: garantia.cache,
        sincronizando: false,
        falha: garantia.falha,
      });
      if (visao.tipo !== 'conteudo') {
        falhar(visao.tipo === 'sem_dados' ? visao.texto : s.conferir.falhou);
        return;
      }
      conferencia = 'conferindo';
      progresso = { feitos: 0, total };
      const conferido = await conferirConjunto(LOTERIA, resultado.jogos, visao.concursos, {
        aoProgredir: (feitos, todos) => {
          if (minha === sequencia) progresso = { feitos, total: todos };
        },
        cancelado: () => minha !== sequencia,
      });
      if (minha !== sequencia || conferido === null) return;
      resumo = conferido;
      conferencia = 'pronta';
    } catch {
      if (minha === sequencia) falhar(s.conferir.falhou);
    }
  }
</script>

<section class="saida" aria-labelledby="titulo-saida">
  <h3 id="titulo-saida">{s.titulo}</h3>

  <!-- Salvar em Meus jogos -->
  <section class="bloco" aria-labelledby="titulo-salvar">
    <h4 id="titulo-salvar">{s.salvar.titulo}</h4>
    <p class="mensagem">{s.salvar.ajuda(MAXIMO_JOGOS_SALVOS)}</p>

    {#if etapa === 'confirmar' && plano !== null}
      <div class="confirmacao" role="group" aria-label={s.salvar.titulo}>
        {#if plano.sobram > 0}
          <Aviso tipo="erro">
            {s.salvar.naoCabe(
              plano.novos.length,
              plano.guardados,
              MAXIMO_JOGOS_SALVOS,
              plano.cabem,
            )}
            {s.salvar.orientaApagar}
          </Aviso>
        {:else}
          <p class="mensagem destaque">
            {s.salvar.resumo(plano.novos.length, plano.jaSalvos, depois, MAXIMO_JOGOS_SALVOS)}
          </p>
        {/if}
        <div class="acoes">
          {#if plano.sobram === 0}
            <button type="button" class="botao principal" onclick={() => void salvar(false)}>
              {s.salvar.confirmar}
            </button>
          {:else if plano.gravaveis > 0}
            <button type="button" class="botao principal" onclick={() => void salvar(true)}>
              {s.salvar.soOsQueCabem(plano.gravaveis)}
            </button>
          {/if}
          <button type="button" class="botao" onclick={cancelarSalvar}>{s.salvar.cancelar}</button>
        </div>
      </div>
    {:else}
      <div class="acoes">
        <button
          type="button"
          class="botao principal"
          disabled={ocupadoSalvando}
          onclick={() => void verificarEspaco()}
        >
          {etapa === 'verificando'
            ? s.salvar.verificando
            : etapa === 'salvando'
              ? s.salvar.salvando
              : s.salvar.botao(total)}
        </button>
        {#if salvouAgora}
          <a class="botao" href={hashDosJogos(LOTERIA)}>{s.salvar.verMeusJogos}</a>
        {/if}
      </div>
    {/if}
    <p class="mensagem status" role="status" data-tipo={statusSalvar?.tipo ?? 'nenhum'}>
      {#if statusSalvar !== null}
        {#if statusSalvar.tipo === 'erro'}<span class="marca" aria-hidden="true">!</span>{/if}
        {statusSalvar.texto}
      {/if}
    </p>
  </section>

  <!-- Exportar como texto -->
  <section class="bloco" aria-labelledby="titulo-exportar">
    <h4 id="titulo-exportar">{s.exportar.titulo}</h4>
    <p class="mensagem">{s.exportar.ajuda}</p>
    <div class="acoes">
      <button type="button" class="botao" onclick={exportar}>{s.exportar.botao}</button>
    </div>
    <p class="mensagem status" role="status" data-tipo={statusExportar?.tipo ?? 'nenhum'}>
      {#if statusExportar !== null}
        {#if statusExportar.tipo === 'erro'}<span class="marca" aria-hidden="true">!</span>{/if}
        {statusExportar.texto}
      {/if}
    </p>
  </section>

  <!-- Conferir contra o histórico -->
  <section class="bloco" aria-labelledby="titulo-conferir">
    <h4 id="titulo-conferir">{s.conferir.titulo}</h4>
    <p class="mensagem">{s.conferir.ajuda}</p>
    <div class="acoes">
      <button type="button" class="botao" disabled={conferindo} onclick={() => void conferir()}>
        {s.conferir.botao}
      </button>
    </div>
    {#if conferencia === 'carregando'}
      <p class="mensagem" role="status" aria-busy="true">{s.conferir.carregando}</p>
    {:else if conferencia === 'conferindo'}
      <div class="progresso" aria-busy="true">
        <p class="mensagem" role="status">
          {s.conferir.conferindo(progresso.feitos, progresso.total)}
        </p>
        <progress
          max={progresso.total}
          value={progresso.feitos}
          aria-label={s.conferir.conferindo(progresso.feitos, progresso.total)}
        ></progress>
      </div>
    {:else if conferencia === 'erro' && erroConferencia !== null}
      <Aviso tipo="erro">{erroConferencia}</Aviso>
    {/if}

    {#if resumo !== null}
      <div class="resumo">
        <h5>{s.conferir.tituloResultado(resumo.totalConcursos)}</h5>
        {#if resumo.melhor === null}
          <p class="mensagem">{textos.conferir.resultado.semConcursos}</p>
        {:else}
          <p class="mensagem destaque">
            {s.conferir.melhor(resumo.melhor.acertos, resumo.melhor.jogos)}
          </p>
          <ul class="faixas" aria-label={s.conferir.rotuloFaixas}>
            {#each resumo.faixas as faixa (faixa.acertos)}
              <li>{s.conferir.faixa(faixa.acertos, faixa.jogos)}</li>
            {/each}
          </ul>
          <p class="mensagem">{s.conferir.nota}</p>
        {/if}
      </div>
    {/if}
  </section>
</section>

<style>
  h3 {
    font: var(--fonte-titulo-m);
  }
  h4 {
    font: var(--fonte-titulo-m);
  }
  h5 {
    font: var(--fonte-rotulo-g);
  }
  .saida {
    display: grid;
    gap: var(--esp-3);
    min-width: 0;
    margin-top: var(--esp-4);
    padding-top: var(--esp-3);
    border-top: 1px solid var(--cor-contorno-var);
  }
  .bloco {
    display: grid;
    gap: var(--esp-2);
    min-width: 0;
    padding-top: var(--esp-3);
    border-top: 1px solid var(--cor-contorno-var);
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
  .status[data-tipo='nenhum'] {
    display: none;
  }
  .status[data-tipo='erro'] {
    color: var(--cor-erro);
    font-weight: 600;
  }
  .marca {
    display: inline-grid;
    place-items: center;
    width: 1.25rem;
    aspect-ratio: 1;
    margin-right: var(--esp-1);
    border-radius: var(--raio-cheio);
    background: var(--cor-erro);
    color: var(--cor-cont-altissimo);
    font-size: 0.75rem;
    font-weight: 700;
  }
  .confirmacao {
    display: grid;
    gap: var(--esp-3);
  }
  .acoes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--esp-3);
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
    text-decoration: none;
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
  .progresso {
    display: grid;
    gap: var(--esp-2);
  }
  progress {
    width: 100%;
    max-width: 26rem;
    height: 0.75rem;
    accent-color: var(--cor-primaria);
  }
  .resumo {
    display: grid;
    gap: var(--esp-2);
    padding: var(--esp-3);
    border: 1px solid var(--cor-contorno-var);
    border-radius: var(--raio-m);
  }
  .faixas {
    display: grid;
    gap: var(--esp-1);
    margin: 0;
    padding-left: var(--esp-4);
    font: var(--fonte-corpo-m);
    font-variant-numeric: tabular-nums;
  }
</style>
