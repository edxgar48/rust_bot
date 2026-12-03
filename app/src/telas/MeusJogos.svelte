<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import Aviso from '../componentes/Aviso.svelte';
  import FolhaModal from '../componentes/FolhaModal.svelte';
  import Segmentado from '../componentes/Segmentado.svelte';
  import type { OpcaoSegmentada } from '../componentes/tipos';
  import type { OpcoesSincronizacao, ResultadoCache } from '../dados/cliente';
  import { formatarDataHora } from '../dados/estado-sincronizacao';
  import type { ResultadoGarantia } from '../dados/sob-demanda';
  import { SLUGS, type ConcursoHistorico, type Slug, type UltimoV1 } from '../dados/tipos';
  import { TAMANHO_MAXIMO_ARQUIVO } from '../jogos/arquivo';
  import { maximoDaLoteria } from '../jogos/limites';
  import {
    FAIXA_PREMIO,
    LIMITE_RESULTADOS_LISTADOS,
    novidadesDaLoteria,
    type NovidadeJogo,
  } from '../jogos/conferencia-automatica';
  import { TAMANHO_MAXIMO_NOME, validarNome, type JogoSalvo } from '../jogos/jogo';
  import type { RepositorioJogos } from '../jogos/repositorio';
  import {
    apagarJogosDaLoteria,
    exportarJogos,
    importarJogos,
    marcarComoVisto,
  } from '../jogos/servico';
  import { baixarTexto, lerTextoDoArquivo } from '../lib/download';
  import { gravarLoteriaGuardada, lerLoteriaGuardada } from '../lib/loteria-guardada';
  import {
    LOTERIA_PADRAO,
    hashDoJogo,
    hashDosJogos,
    loteriaDoHash,
    rotaDoHash,
    secaoConferirDoHash,
  } from '../lib/rotas';
  import { textos } from '../lib/textos';
  import { conferirJogo } from './conferir';
  import PremiosDosJogos from './PremiosDosJogos.svelte';
  import { resumirPremiosDoConcurso } from './premios';

  interface Props {
    jogos: RepositorioJogos;
    fonte: {
      lerCache: (opcoes: OpcoesSincronizacao) => Promise<ResultadoCache | null>;
      /**
       * Baixa o que falta (sob demanda). Usado só quando há jogos e o histórico em cache
       * falta ou é mais antigo que o último concurso; sem ele a tela só lê o cache.
       */
      garantir?: (opcoes: OpcoesSincronizacao) => Promise<ResultadoGarantia>;
    };
    /** Carrega o jogo no volante de Conferir jogo. */
    aoConferir: (jogo: JogoSalvo) => void;
  }

  let { jogos, fonte, aoConferir }: Props = $props();

  type Mensagem = { tipo: 'ok' | 'erro'; texto: string };

  let loteria = $state<Slug>(
    loteriaDoHash(location.hash) ?? lerLoteriaGuardada() ?? LOTERIA_PADRAO,
  );
  // null = ainda carregando ou leitura falhou (ver `falhaAoListar`); nunca "vazio" por engano.
  let todos = $state.raw<JogoSalvo[] | null>(null);
  let falhaAoListar = $state(false);
  let volatil = $state(false);
  let historico = $state.raw<readonly ConcursoHistorico[] | null>(null);
  let ultimo = $state.raw<UltimoV1 | null>(null);
  let mensagem = $state<Mensagem | null>(null);
  let desfazer = $state.raw<JogoSalvo | null>(null);
  let ocupado = $state(false);
  let sequenciaHistorico = 0;

  let editandoId = $state<string | null>(null);
  let textoEdicao = $state('');
  let erroEdicao = $state<string | null>(null);
  let paraApagar = $state.raw<JogoSalvo | null>(null);
  // Elemento que abriu a confirmação: recebe o foco de volta se a pessoa desistir.
  let gatilhoApagar: HTMLElement | null = null;

  let tituloLista: HTMLElement | undefined = $state();
  let campoEdicao: HTMLInputElement | undefined = $state();
  let campoArquivo: HTMLInputElement | undefined = $state();

  const idBase = $props.id();

  const opcoesLoteria: readonly OpcaoSegmentada<Slug>[] = SLUGS.map((slug) => ({
    valor: slug,
    rotulo: textos.loterias[slug],
  }));

  const daLoteria = $derived((todos ?? []).filter((j) => j.loteria === loteria));

  // Paginação (decisão de 2026-12-01: até 10.000 jogos da Lotofácil): só uma página de jogos existe
  // no DOM por vez. Os cartões têm altura variável (edição, novidade), então página em vez de
  // lista virtual; a conferência "melhor resultado" também só calcula os jogos da página.
  const JOGOS_POR_PAGINA = 25;
  let pagina = $state(0);
  let paginaDigitada = $state<number | null>(null);
  const totalPaginas = $derived(Math.max(1, Math.ceil(daLoteria.length / JOGOS_POR_PAGINA)));
  // A lista pode encolher (apagar, trocar de loteria): a página nunca passa da última.
  const paginaAtual = $derived(Math.min(pagina, totalPaginas - 1));
  const daPagina = $derived(
    daLoteria.slice(paginaAtual * JOGOS_POR_PAGINA, (paginaAtual + 1) * JOGOS_POR_PAGINA),
  );
  const nomeLoteria = $derived(textos.loterias[loteria]);

  // Conferência automática (6.4): resultado dos concursos depois da última marca de cada jogo.
  const novidade = $derived(novidadesDaLoteria(loteria, daLoteria, ultimo, historico));
  const novidadePorJogo = $derived(
    new Map<string, NovidadeJogo>((novidade?.jogos ?? []).map((n) => [n.jogoId, n])),
  );
  const faixaMinima = $derived(FAIXA_PREMIO[loteria]);

  // Resumo de premiação: TODOS os jogos salvos da loteria contra o resultado atual (o último
  // concurso do histórico em cache). Sem histórico ou sem jogos, não há resumo.
  const LIMITE_PREMIADOS_POR_FAIXA = 20;
  const premios = $derived.by(() => {
    const atual = historico?.at(-1);
    if (!atual || daLoteria.length === 0) return null;
    return resumirPremiosDoConcurso(loteria, daLoteria, atual, LIMITE_PREMIADOS_POR_FAIXA);
  });

  // Melhor resultado de cada jogo no histórico em cache. Calculado aos poucos (um lote
  // por vez, cedendo o fio entre lotes) para a tela não travar com muitos jogos; cada
  // jogo é calculado uma só vez por histórico (o id e as dezenas de um jogo não mudam).
  type Melhor = { acertos: number; concurso: number };
  const JOGOS_POR_LOTE = 20;
  let melhores = $state.raw<Record<string, Melhor>>({});
  // Sem protótipo: um id como "constructor" não pode colidir com Object.prototype.
  let cacheMelhores: Record<string, Melhor | null> = Object.create(null);
  let historicoDoCache: readonly ConcursoHistorico[] | null = null;

  $effect(() => {
    const h = historico;
    const lista = daPagina;
    return untrack(() => {
      if (h !== historicoDoCache) {
        cacheMelhores = Object.create(null);
        historicoDoCache = h;
      }
      if (h === null || h.length === 0) {
        melhores = {};
        return undefined;
      }
      let proximo = 0;
      let cancelado = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const passo = (): void => {
        if (cancelado) return;
        let calculados = 0;
        while (proximo < lista.length && calculados < JOGOS_POR_LOTE) {
          const j = lista[proximo++] as JogoSalvo;
          if (j.id in cacheMelhores) continue;
          const melhor = conferirJogo(j.loteria, j.dezenas, h).melhor;
          const primeiro = melhor?.concursos[0];
          cacheMelhores[j.id] =
            melhor && primeiro !== undefined
              ? { acertos: melhor.acertos, concurso: primeiro }
              : null;
          calculados++;
        }
        const mapa: Record<string, Melhor> = Object.create(null);
        for (const j of lista) {
          const m = cacheMelhores[j.id];
          if (m) mapa[j.id] = m;
        }
        melhores = mapa;
        if (proximo < lista.length) timer = setTimeout(passo, 0);
      };
      passo();
      return () => {
        cancelado = true;
        if (timer !== undefined) clearTimeout(timer);
      };
    });
  });

  const dezena2 = (d: number): string => String(d).padStart(2, '0');
  const descricao = (j: JogoSalvo): string =>
    j.nome ?? `${textos.jogos.semNome} (${j.dezenas.map(dezena2).join(' ')})`;

  async function recarregar(): Promise<void> {
    try {
      todos = await jogos.listar();
      falhaAoListar = false;
    } catch {
      // Não finge lista vazia: sem a leitura, a tela mostra o erro e bloqueia Exportar.
      todos = null;
      falhaAoListar = true;
    }
    volatil = Boolean(jogos.aviso);
  }

  /**
   * Lê o cache; sem histórico guardado, o jogo simplesmente não mostra os resultados.
   * Se há jogos e o histórico falta ou é mais antigo que o último concurso, baixa sob
   * demanda (quando a sessão oferece `garantir`) e lê de novo.
   */
  async function carregarHistorico(slug: Slug): Promise<void> {
    const minha = ++sequenciaHistorico;
    historico = null;
    ultimo = null;
    const opcoes: OpcoesSincronizacao = { arquivos: ['historico', 'ultimo'], loterias: [slug] };
    const aplicar = (cache: ResultadoCache | null): { h: number | null; u: number | null } => {
      const dados = cache?.loterias[slug]?.dados;
      historico = dados?.historico?.concursos ?? null;
      ultimo = dados?.ultimo ?? null;
      const ultimos = historico?.at(-1);
      return { h: historico === null ? null : (ultimos?.[0] ?? 0), u: ultimo?.concurso ?? null };
    };
    try {
      const lido = await fonte.lerCache(opcoes);
      // Resposta de uma troca de loteria que já ficou para trás: não pode sobrescrever o estado
      // (o histórico de OUTRA loteria sob os jogos desta faria o app conferir tudo contra o errado).
      if (minha !== sequenciaHistorico) return;
      const { h, u } = aplicar(lido);
      const defasado = h === null || (u !== null && h < u);
      if (fonte.garantir && defasado && (await jogos.listar(slug)).length > 0) {
        await fonte.garantir(opcoes);
        if (minha !== sequenciaHistorico) return;
        aplicar(await fonte.lerCache(opcoes));
      }
    } catch {
      if (minha === sequenciaHistorico) {
        historico = null;
        ultimo = null;
      }
    }
  }

  function trocarLoteria(slug: Slug): void {
    if (slug === loteria) return;
    loteria = slug;
    pagina = 0;
    editandoId = null;
    mensagem = null;
    desfazer = null;
    gravarLoteriaGuardada(slug);
    history.replaceState(history.state, '', hashDosJogos(slug));
    void carregarHistorico(slug);
  }

  function aoMudarHash(): void {
    if (
      rotaDoHash(location.hash) !== 'conferir' ||
      secaoConferirDoHash(location.hash) !== 'jogos'
    ) {
      return;
    }
    const daUrl = loteriaDoHash(location.hash);
    if (daUrl !== null && daUrl !== loteria) {
      loteria = daUrl;
      pagina = 0;
      editandoId = null;
      void carregarHistorico(daUrl);
    }
  }

  /** Troca de página: leva o foco ao título da lista (a lista nova começa logo abaixo dele). */
  async function irParaPagina(nova: number): Promise<void> {
    pagina = Math.min(Math.max(0, nova), totalPaginas - 1);
    editandoId = null;
    erroEdicao = null;
    await tick();
    tituloLista?.focus();
    tituloLista?.scrollIntoView?.({ block: 'start' });
  }

  /** "Ir para a página": um número fora do intervalo vai para a primeira ou a última. */
  function irParaPaginaDigitada(evento: SubmitEvent): void {
    evento.preventDefault();
    if (paginaDigitada === null || !Number.isFinite(Number(paginaDigitada))) return;
    void irParaPagina(Math.trunc(Number(paginaDigitada)) - 1);
  }

  // ---------------------------------------------------------------- renomear

  const idBotaoRenomear = (id: string): string => `${idBase}-renomear-${id}`;

  /** O botão Renomear some enquanto o campo está aberto: ao voltar, o foco vai para o novo botão. */
  async function devolverFocoRenomear(id: string): Promise<void> {
    await tick();
    const botao = document.getElementById(idBotaoRenomear(id));
    (botao ?? tituloLista)?.focus();
  }

  async function comecarEdicao(jogo: JogoSalvo): Promise<void> {
    editandoId = jogo.id;
    textoEdicao = jogo.nome ?? '';
    erroEdicao = null;
    await tick();
    campoEdicao?.focus();
  }

  async function cancelarEdicao(): Promise<void> {
    const id = editandoId;
    editandoId = null;
    erroEdicao = null;
    if (id !== null) await devolverFocoRenomear(id);
  }

  async function salvarEdicao(evento: SubmitEvent, jogo: JogoSalvo): Promise<void> {
    evento.preventDefault();
    const nome = validarNome(textoEdicao);
    if (!nome.ok) {
      erroEdicao = textos.jogos.nomeInvalido(TAMANHO_MAXIMO_NOME);
      campoEdicao?.focus();
      return;
    }
    try {
      const novo = await jogos.renomear(jogo.id, nome.valor);
      mensagem = novo
        ? { tipo: 'ok', texto: textos.jogos.nomeAtualizado }
        : { tipo: 'erro', texto: textos.jogos.renomearFalhou };
    } catch {
      mensagem = { tipo: 'erro', texto: textos.jogos.renomearFalhou };
    }
    desfazer = null;
    editandoId = null;
    erroEdicao = null;
    await recarregar();
    await devolverFocoRenomear(jogo.id);
  }

  // ---------------------------------------------------------------- apagar e desfazer

  function pedirApagar(jogo: JogoSalvo, evento: Event): void {
    gatilhoApagar = evento.currentTarget as HTMLElement;
    paraApagar = jogo;
  }

  async function fecharConfirmacao(): Promise<void> {
    paraApagar = null;
    await tick();
    gatilhoApagar?.focus();
  }

  async function confirmarApagar(): Promise<void> {
    const jogo = paraApagar;
    if (!jogo) return;
    paraApagar = null;
    try {
      await jogos.apagar(jogo.id);
      desfazer = jogo;
      mensagem = { tipo: 'ok', texto: textos.jogos.apagado };
    } catch {
      mensagem = { tipo: 'erro', texto: textos.jogos.apagarFalhou };
    }
    await recarregar();
    await tick();
    // O botão que abriu a confirmação some junto com o jogo: o foco vai para a lista.
    tituloLista?.focus();
  }

  async function desfazerApagar(): Promise<void> {
    const jogo = desfazer;
    if (!jogo) return;
    desfazer = null;
    try {
      await jogos.gravar([jogo]);
      mensagem = { tipo: 'ok', texto: textos.jogos.desfeito };
    } catch {
      mensagem = { tipo: 'erro', texto: textos.jogos.desfazerFalhou };
    }
    await recarregar();
  }

  // ---------------------------------------------------------------- marcar como visto

  async function marcarVisto(jogo: JogoSalvo, n: NovidadeJogo): Promise<void> {
    desfazer = null;
    try {
      const novo = await marcarComoVisto(jogos, jogo.id, n.ultimoConcurso);
      mensagem = novo
        ? { tipo: 'ok', texto: textos.novidade.marcado }
        : { tipo: 'erro', texto: textos.novidade.marcarFalhou };
    } catch {
      mensagem = { tipo: 'erro', texto: textos.novidade.marcarFalhou };
    }
    await recarregar();
    await devolverFocoRenomear(jogo.id);
  }

  // ---------------------------------------------------------------- exportar e importar

  /** Exporta os jogos de TODAS as loterias e devolve o resultado para quem o mostra. */
  async function exportar(): Promise<Mensagem | null> {
    if (ocupado) return null;
    ocupado = true;
    desfazer = null;
    let resultado: Mensagem;
    try {
      const arquivo = await exportarJogos(jogos);
      if (arquivo.quantidade === 0) {
        resultado = { tipo: 'erro', texto: textos.jogos.nadaParaExportar };
      } else if (baixarTexto(arquivo.nome, arquivo.conteudo)) {
        resultado = {
          tipo: 'ok',
          texto: textos.jogos.exportado(arquivo.quantidade, arquivo.nome),
        };
      } else {
        resultado = { tipo: 'erro', texto: textos.jogos.exportarFalhou };
      }
    } catch {
      resultado = { tipo: 'erro', texto: textos.jogos.exportarFalhou };
    } finally {
      ocupado = false;
    }
    return resultado;
  }

  async function exportarDaPagina(): Promise<void> {
    mensagem = (await exportar()) ?? mensagem;
  }

  // ---------------------------------------------------------------- apagar todos da loteria

  /** Quantos jogos a confirmação aberta vai apagar (fixado ao abrir; `null` = fechada). */
  let apagarTodos = $state<{ loteria: Slug; quantidade: number } | null>(null);
  let avisoApagarTodos = $state<Mensagem | null>(null);
  let apagando = $state(false);
  let botaoCancelarTodos: HTMLButtonElement | undefined = $state();
  let botaoApagarTodos: HTMLButtonElement | undefined = $state();

  async function pedirApagarTodos(): Promise<void> {
    if (daLoteria.length === 0) return;
    apagarTodos = { loteria, quantidade: daLoteria.length };
    avisoApagarTodos = null;
    await tick();
    // Foco inicial no botão seguro, nunca no destrutivo.
    botaoCancelarTodos?.focus();
  }

  async function fecharApagarTodos(): Promise<void> {
    if (ocupado) return;
    apagarTodos = null;
    await tick();
    botaoApagarTodos?.focus();
  }

  async function exportarAntes(): Promise<void> {
    avisoApagarTodos = (await exportar()) ?? avisoApagarTodos;
  }

  async function confirmarApagarTodos(): Promise<void> {
    const alvo = apagarTodos;
    if (!alvo || ocupado) return;
    ocupado = true;
    apagando = true;
    avisoApagarTodos = { tipo: 'ok', texto: textos.jogos.apagandoTodos };
    desfazer = null;
    editandoId = null;
    try {
      const apagados = await apagarJogosDaLoteria(jogos, alvo.loteria);
      mensagem = {
        tipo: 'ok',
        texto: textos.jogos.todosApagados(textos.loterias[alvo.loteria], apagados),
      };
    } catch {
      mensagem = { tipo: 'erro', texto: textos.jogos.apagarTodosFalhou };
    }
    apagarTodos = null;
    pagina = 0;
    // Sempre relê do banco: a lista nunca mostra um estado que a gravação não confirmou.
    await recarregar();
    ocupado = false;
    apagando = false;
    await tick();
    tituloLista?.focus();
  }

  async function aoEscolherArquivo(): Promise<void> {
    const arquivo = campoArquivo?.files?.[0];
    if (!arquivo || ocupado) return;
    ocupado = true;
    desfazer = null;
    try {
      if (arquivo.size > TAMANHO_MAXIMO_ARQUIVO) {
        mensagem = { tipo: 'erro', texto: textos.jogos.recusa.grande };
        return;
      }
      const texto = await lerTextoDoArquivo(arquivo);
      const r = await importarJogos(jogos, texto);
      if (r.tipo === 'recusado') {
        mensagem = { tipo: 'erro', texto: textos.jogos.recusa[r.motivo] };
      } else {
        const partes = [
          textos.jogos.resultadoImportacao(r.entraram, r.ignorados, r.invalidos, r.foraDoTeto),
        ];
        if (r.foraDoTeto > 0) {
          partes.push(
            textos.jogos.foraDoTetoDetalhe(
              SLUGS.filter((s) => (r.foraDoTetoPorLoteria[s] ?? 0) > 0).map((s) => ({
                loteria: textos.loterias[s],
                quantidade: r.foraDoTetoPorLoteria[s] ?? 0,
                maximo: maximoDaLoteria(s),
              })),
            ),
          );
        }
        mensagem = { tipo: r.foraDoTeto > 0 ? 'erro' : 'ok', texto: partes.join(' ') };
        await recarregar();
      }
    } catch {
      mensagem = { tipo: 'erro', texto: textos.jogos.recusa.leitura };
    } finally {
      // Permite escolher o mesmo arquivo de novo.
      if (campoArquivo) campoArquivo.value = '';
      ocupado = false;
    }
  }

  onMount(() => {
    void recarregar();
    void carregarHistorico(loteria);
    return () => {
      sequenciaHistorico++;
    };
  });
</script>

<svelte:window onhashchange={aoMudarHash} />

{#snippet paginacao(lugar: 'topo' | 'base')}
  {#if totalPaginas > 1}
    {@const p = textos.jogos.paginacao}
    <nav class="paginacao" aria-label={p.rotulo}>
      <p class="discreto" aria-live={lugar === 'base' ? 'polite' : undefined}>
        {p.faixa(
          paginaAtual * JOGOS_POR_PAGINA + 1,
          Math.min((paginaAtual + 1) * JOGOS_POR_PAGINA, daLoteria.length),
          daLoteria.length,
        )}
        · {p.posicao(paginaAtual + 1, totalPaginas)}
      </p>
      <div class="acoes">
        <button
          type="button"
          class="botao"
          disabled={paginaAtual === 0}
          onclick={() => void irParaPagina(0)}
        >
          {p.primeira}
        </button>
        <button
          type="button"
          class="botao"
          disabled={paginaAtual === 0}
          onclick={() => void irParaPagina(paginaAtual - 1)}
        >
          {p.anterior}
        </button>
        <button
          type="button"
          class="botao"
          disabled={paginaAtual >= totalPaginas - 1}
          onclick={() => void irParaPagina(paginaAtual + 1)}
        >
          {p.proxima}
        </button>
        <button
          type="button"
          class="botao"
          disabled={paginaAtual >= totalPaginas - 1}
          onclick={() => void irParaPagina(totalPaginas - 1)}
        >
          {p.ultima}
        </button>
      </div>
      {#if lugar === 'base' && totalPaginas > 4}
        <form class="ir-pagina" novalidate onsubmit={irParaPaginaDigitada}>
          <label for="{idBase}-pagina">{p.irPara}</label>
          <input
            id="{idBase}-pagina"
            type="number"
            inputmode="numeric"
            min="1"
            max={totalPaginas}
            bind:value={paginaDigitada}
          />
          <button type="submit" class="botao">{p.ir}</button>
        </form>
      {/if}
    </nav>
  {/if}
{/snippet}

<h2 id="titulo-aba">{textos.jogos.titulo}</h2>

<div class="pilha">
  <div class="controle">
    <Segmentado
      opcoes={opcoesLoteria}
      valor={loteria}
      rotuloGrupo={textos.jogos.rotuloLoteria}
      aoMudar={trocarLoteria}
    />
  </div>

  {#if volatil}
    <Aviso tipo="erro">{textos.jogos.volatil}</Aviso>
  {/if}

  <div class="acoes" role="group" aria-label={textos.jogos.rotuloBackup}>
    <button
      type="button"
      class="botao"
      disabled={ocupado || falhaAoListar || (todos?.length ?? 0) === 0}
      onclick={() => void exportarDaPagina()}
    >
      {textos.jogos.exportar}
    </button>
    <button type="button" class="botao" disabled={ocupado} onclick={() => campoArquivo?.click()}>
      {ocupado ? textos.jogos.importando : textos.jogos.importar}
    </button>
    <input
      bind:this={campoArquivo}
      id="{idBase}-arquivo"
      class="oculto"
      type="file"
      accept="application/json,.json"
      tabindex="-1"
      aria-hidden="true"
      onchange={() => void aoEscolherArquivo()}
    />
  </div>

  <div class="acoes">
    <button
      bind:this={botaoApagarTodos}
      type="button"
      class="botao alerta"
      disabled={ocupado || falhaAoListar || daLoteria.length === 0}
      aria-label={textos.jogos.apagarTodosAcao(nomeLoteria, daLoteria.length)}
      onclick={() => void pedirApagarTodos()}
    >
      {textos.jogos.apagarTodos}
    </button>
  </div>

  <div class="viva">
    <p class="mensagem" role="status" data-tipo={mensagem?.tipo ?? 'nenhum'}>
      {mensagem?.texto ?? ''}
    </p>
    {#if desfazer}
      <button type="button" class="botao" onclick={() => void desfazerApagar()}>
        {textos.jogos.desfazer}
      </button>
    {/if}
  </div>

  {#if falhaAoListar}
    <Aviso tipo="erro">{textos.jogos.falhaListar}</Aviso>
    <div class="acoes">
      <button type="button" class="botao" onclick={() => void recarregar()}>
        {textos.jogos.tentarDeNovo}
      </button>
    </div>
  {:else if todos === null}
    <p class="discreto" role="status">{textos.jogos.carregando}</p>
  {:else}
    <h3 bind:this={tituloLista} class="titulo-lista" tabindex="-1">
      {textos.jogos.lista(nomeLoteria, daLoteria.length)}
    </h3>
    {#if novidade}
      <p class="discreto">{textos.novidade.listaResumo(novidade.jogos.length)}</p>
      {#if novidade.conferidos > 0}
        <Aviso>{textos.novidade.premioNota}</Aviso>
      {/if}
    {/if}
    {#if daLoteria.length === 0}
      <div class="vazio">
        <p>{textos.jogos.vazio(nomeLoteria)}</p>
        <p class="discreto">{textos.jogos.vazioOrienta}</p>
        <div class="acoes">
          <button
            type="button"
            class="botao"
            onclick={() => {
              location.hash = hashDoJogo(loteria);
            }}
          >
            {textos.jogos.irParaConferir}
          </button>
        </div>
      </div>
    {:else}
      {#if premios}
        <PremiosDosJogos resumo={premios} jogos={daLoteria} />
      {/if}
      {@render paginacao('topo')}
      <ul class="lista">
        {#each daPagina as jogo (jogo.id)}
          {@const melhor = melhores[jogo.id]}
          {@const quando = formatarDataHora(jogo.criadoEm)}
          {@const novo = novidadePorJogo.get(jogo.id)}
          <li class="jogo" class:com-novidade={novo !== undefined}>
            {#if editandoId === jogo.id}
              <form class="edicao" onsubmit={(e) => void salvarEdicao(e, jogo)}>
                <label for="{idBase}-nome-{jogo.id}">{textos.jogos.campoNome}</label>
                <input
                  bind:this={campoEdicao}
                  id="{idBase}-nome-{jogo.id}"
                  type="text"
                  autocomplete="off"
                  maxlength={TAMANHO_MAXIMO_NOME}
                  aria-invalid={erroEdicao !== null}
                  aria-describedby={erroEdicao !== null ? `${idBase}-erro-${jogo.id}` : undefined}
                  bind:value={textoEdicao}
                  onkeydown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      void cancelarEdicao();
                    }
                  }}
                />
                {#if erroEdicao !== null}
                  <p id="{idBase}-erro-{jogo.id}" class="erro-campo" role="alert">{erroEdicao}</p>
                {/if}
                <div class="acoes">
                  <button type="submit" class="botao primario">{textos.jogos.salvarNome}</button>
                  <button type="button" class="botao" onclick={() => void cancelarEdicao()}>
                    {textos.jogos.cancelar}
                  </button>
                </div>
              </form>
            {:else}
              <p class="nome" class:sem-nome={jogo.nome === null}>
                {jogo.nome ?? textos.jogos.semNome}
              </p>
              <p class="resumo">{textos.jogos.resumo(nomeLoteria, jogo.dezenas.length)}</p>
              <p class="dezenas">
                <span class="so-leitor">
                  {textos.jogos.dezenasRotulo}: {jogo.dezenas.join(', ')}.
                </span>
                {#each jogo.dezenas as d (d)}
                  <span class="dezena" aria-hidden="true">{dezena2(d)}</span>
                {/each}
              </p>
              {#if quando}
                <p class="discreto">{textos.jogos.salvoEm(quando)}</p>
              {/if}
              {#if novo}
                <div class="novidade" data-estado={novo.estado}>
                  <p class="selo">{textos.novidade.selo(novo.ultimoConcurso)}</p>
                  {#if novo.estado === 'pendente'}
                    <p class="discreto">{textos.novidade.jogoPendente(novo.ultimoConcurso)}</p>
                  {:else}
                    <ul class="resultados">
                      {#each novo.resultados as r (r.concurso)}
                        <li>{textos.novidade.resultado(r.concurso, r.acertos)}</li>
                      {/each}
                    </ul>
                    {#if novo.totalConcursos > LIMITE_RESULTADOS_LISTADOS}
                      <p class="discreto">
                        {textos.novidade.resultadosMais(
                          novo.totalConcursos - LIMITE_RESULTADOS_LISTADOS,
                        )}
                      </p>
                    {/if}
                    {#if novo.melhor && novo.totalConcursos > 1}
                      <p class="melhor">
                        {textos.novidade.melhorNovos(novo.melhor.acertos, novo.melhor.concurso)}
                      </p>
                    {/if}
                    {#if novo.naFaixaPremio}
                      <p class="faixa">{textos.novidade.naFaixa(faixaMinima)}</p>
                    {/if}
                    <div class="acoes">
                      <button
                        type="button"
                        class="botao primario"
                        aria-label={textos.jogos.acaoDe(
                          textos.novidade.marcarVisto,
                          descricao(jogo),
                        )}
                        onclick={() => void marcarVisto(jogo, novo)}
                      >
                        {textos.novidade.marcarVisto}
                      </button>
                    </div>
                  {/if}
                </div>
              {/if}
              {#if melhor}
                <p class="melhor">{textos.jogos.melhor(melhor.acertos, melhor.concurso)}</p>
              {/if}
              <div class="acoes">
                <button
                  type="button"
                  class="botao primario"
                  aria-label={textos.jogos.acaoDe(textos.jogos.conferir, descricao(jogo))}
                  onclick={() => aoConferir(jogo)}
                >
                  {textos.jogos.conferir}
                </button>
                <button
                  type="button"
                  class="botao"
                  id={idBotaoRenomear(jogo.id)}
                  aria-label={textos.jogos.acaoDe(textos.jogos.renomear, descricao(jogo))}
                  onclick={() => void comecarEdicao(jogo)}
                >
                  {textos.jogos.renomear}
                </button>
                <button
                  type="button"
                  class="botao"
                  aria-label={textos.jogos.acaoDe(textos.jogos.apagar, descricao(jogo))}
                  onclick={(e) => pedirApagar(jogo, e)}
                >
                  {textos.jogos.apagar}
                </button>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
      {@render paginacao('base')}
    {/if}
  {/if}

  <Aviso>{textos.jogos.localAviso}</Aviso>
  <Aviso>{textos.avisos.naoPreveConferir} {textos.avisos.jogoResponsavel}</Aviso>
</div>

{#if apagarTodos}
  {@const nomeAlvo = textos.loterias[apagarTodos.loteria]}
  <FolhaModal
    titulo={textos.jogos.apagarTodosTitulo(nomeAlvo)}
    aoFechar={() => void fecharApagarTodos()}
  >
    <p class="confirma">
      <strong>{textos.jogos.apagarTodosTexto(nomeAlvo, apagarTodos.quantidade)}</strong>
    </p>
    <p class="confirma">{textos.jogos.apagarTodosSemDesfazer}</p>
    <p class="confirma discreto">{textos.jogos.exportarAntesNota}</p>
    <p class="mensagem" role="status" data-tipo={avisoApagarTodos?.tipo ?? 'nenhum'}>
      {avisoApagarTodos?.texto ?? ''}
    </p>
    <div class="acoes">
      <button
        bind:this={botaoCancelarTodos}
        type="button"
        class="botao"
        disabled={ocupado}
        onclick={() => void fecharApagarTodos()}
      >
        {textos.jogos.cancelar}
      </button>
      <button type="button" class="botao" disabled={ocupado} onclick={() => void exportarAntes()}>
        {textos.jogos.exportarAntes}
      </button>
      <button
        type="button"
        class="botao perigo"
        disabled={ocupado}
        onclick={() => void confirmarApagarTodos()}
      >
        {apagando
          ? textos.jogos.apagandoTodos
          : textos.jogos.apagarTodosConfirma(apagarTodos.quantidade)}
      </button>
    </div>
  </FolhaModal>
{/if}

{#if paraApagar}
  <FolhaModal titulo={textos.jogos.confirmaTitulo} aoFechar={() => void fecharConfirmacao()}>
    <p class="confirma">{textos.jogos.confirmaTexto(descricao(paraApagar))}</p>
    <div class="acoes">
      <button type="button" class="botao perigo" onclick={() => void confirmarApagar()}>
        {textos.jogos.confirmaApagar}
      </button>
      <button type="button" class="botao" onclick={() => void fecharConfirmacao()}>
        {textos.jogos.cancelar}
      </button>
    </div>
  </FolhaModal>
{/if}

<style>
  h2 {
    font: var(--fonte-titulo-g);
  }
  .pilha {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--esp-3);
    margin-top: var(--esp-4);
  }
  .controle {
    max-width: 26rem;
  }
  .discreto {
    color: var(--cor-texto-var);
    font: var(--fonte-corpo-m);
  }
  .acoes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--esp-3);
  }
  .oculto {
    display: none;
  }
  .paginacao {
    display: grid;
    gap: var(--esp-2);
  }
  .ir-pagina {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--esp-2);
  }
  .ir-pagina label {
    font: var(--fonte-rotulo-g);
  }
  .ir-pagina input {
    width: 6rem;
    min-height: var(--alvo-minimo);
    padding: 0 var(--esp-3);
    border: 1px solid var(--cor-contorno);
    border-radius: var(--raio-p);
    background: var(--cor-superficie);
    color: var(--cor-texto);
    font: var(--fonte-corpo-g);
  }
  .viva {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--esp-3);
  }
  .mensagem {
    flex: 1 1 14rem;
    min-width: 0;
    font: var(--fonte-corpo-m);
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .mensagem[data-tipo='erro'] {
    color: var(--cor-erro);
  }
  .mensagem[data-tipo='nenhum'] {
    display: none;
  }
  .titulo-lista {
    font: var(--fonte-titulo-m);
  }
  .titulo-lista:focus {
    outline: none;
  }
  .vazio {
    display: grid;
    gap: var(--esp-2);
    padding: var(--esp-4);
    border: 1px dashed var(--cor-contorno);
    border-radius: var(--raio-m);
  }
  .lista {
    display: grid;
    gap: var(--esp-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .jogo {
    display: grid;
    gap: var(--esp-2);
    padding: var(--esp-4);
    border: 1px solid var(--cor-contorno-var);
    border-radius: var(--raio-m);
    background: var(--cor-superficie);
  }
  /* Jogo com concurso novo: borda mais grossa na cor primária; o selo em texto também informa. */
  .jogo.com-novidade {
    border-color: var(--cor-primaria);
    border-left-width: 0.375rem;
  }
  .novidade {
    display: grid;
    gap: var(--esp-2);
    padding: var(--esp-3);
    border-radius: var(--raio-p);
    background: var(--cor-cont-altissimo);
  }
  .selo {
    font: var(--fonte-rotulo-g);
    font-weight: 700;
  }
  .resultados {
    display: grid;
    gap: var(--esp-1);
    margin: 0;
    padding: 0;
    list-style: none;
    font: var(--fonte-corpo-m);
    font-variant-numeric: tabular-nums;
  }
  .faixa {
    font: var(--fonte-corpo-m);
    font-weight: 600;
  }
  .nome {
    font: var(--fonte-titulo-m);
    overflow-wrap: anywhere;
  }
  .nome.sem-nome {
    color: var(--cor-texto-var);
    font-weight: 400;
  }
  .resumo {
    color: var(--cor-texto-var);
    font: var(--fonte-corpo-m);
  }
  .dezenas {
    display: flex;
    flex-wrap: wrap;
    gap: var(--esp-1);
    margin: 0;
  }
  .dezena {
    min-width: 2rem;
    padding: 0.125rem var(--esp-1);
    border: 1px solid var(--cor-contorno);
    border-radius: var(--raio-cheio);
    font: var(--fonte-rotulo-g);
    font-variant-numeric: tabular-nums;
    text-align: center;
  }
  .melhor {
    font: var(--fonte-corpo-m);
    font-weight: 600;
  }
  .edicao {
    display: grid;
    gap: var(--esp-2);
  }
  .edicao label {
    font: var(--fonte-rotulo-g);
  }
  .edicao input {
    min-height: var(--alvo-minimo);
    max-width: 26rem;
    padding: 0 var(--esp-3);
    border: 1px solid var(--cor-contorno);
    border-radius: var(--raio-p);
    background: var(--cor-superficie);
    color: var(--cor-texto);
    font: var(--fonte-corpo-g);
  }
  .erro-campo {
    color: var(--cor-erro);
    font: var(--fonte-corpo-m);
    font-weight: 600;
  }
  .confirma {
    margin-bottom: var(--esp-4);
    overflow-wrap: anywhere;
  }
  .botao {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: var(--alvo-minimo);
    min-width: var(--alvo-minimo);
    padding: 0 var(--esp-4);
    border: 1px solid var(--cor-contorno);
    border-radius: var(--raio-cheio);
    background: transparent;
    color: var(--cor-primaria);
    font: var(--fonte-rotulo-g);
    cursor: pointer;
  }
  .botao.primario {
    border-color: var(--cor-primaria);
    background: var(--cor-primaria);
    color: var(--cor-sobre-primaria);
  }
  .botao.perigo {
    border-color: var(--cor-erro);
    background: var(--cor-erro);
    color: var(--cor-sobre-erro);
  }
  /* Ação destrutiva fora da confirmação: contorno e texto na cor de erro; o rótulo também diz. */
  .botao.alerta {
    border-color: var(--cor-erro);
    color: var(--cor-erro);
  }
  .botao:disabled {
    border-color: var(--cor-contorno-var);
    background: transparent;
    color: var(--cor-texto-var);
    cursor: not-allowed;
    opacity: 0.6;
  }
</style>
