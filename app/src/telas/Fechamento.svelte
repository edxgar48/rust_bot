<script lang="ts">
  import { onMount } from 'svelte';
  import Aviso from '../componentes/Aviso.svelte';
  import Cartao from '../componentes/Cartao.svelte';
  import Segmentado from '../componentes/Segmentado.svelte';
  import Volante from '../componentes/Volante.svelte';
  import type { OpcaoSegmentada } from '../componentes/tipos';
  import type { OpcoesSincronizacao, ResultadoCache } from '../dados/cliente';
  import type { ResultadoGarantia } from '../dados/sob-demanda';
  import { SLUGS, type ConcursoHistorico, type Slug } from '../dados/tipos';
  import {
    COBERTURA_MAXIMA,
    COBERTURA_MINIMA,
    DEZENAS_POR_JOGO,
    DEZENA_MAXIMA,
    ErroFechamento,
    MIOLO,
    MOLDURA,
    UNIVERSO_MAXIMO,
    UNIVERSO_MINIMO,
    avaliarFaixa,
    executarFechamento,
    faixaEspelhada,
    formatarDezenas,
    type GrupoLimitado,
    type PedidoFechamento,
    type ProgressoFechamento,
    type ResultadoFechamento,
  } from '../fechamento';
  import type { RepositorioJogos } from '../jogos/repositorio';
  import { gravarLoteriaGuardada, lerLoteriaGuardada } from '../lib/loteria-guardada';
  import {
    LOTERIA_PADRAO,
    hashDoFechamento,
    loteriaDoHash,
    rotaDoHash,
    secaoConferirDoHash,
  } from '../lib/rotas';
  import { textos } from '../lib/textos';
  import type { ResumoDoConjunto } from './conferir-conjunto';
  import { guardarEstadoFechamento, lerEstadoFechamento } from './estado-fechamento';
  import {
    REGRA_MOLDURA_PADRAO,
    descricaoDaRegra,
    faixasDaRegra,
    percentualHistorico,
    type RegraMoldura,
  } from './regra-moldura';
  import SaidaFechamento from './SaidaFechamento.svelte';
  import SeletorDezenas from './SeletorDezenas.svelte';
  import { QUANTIDADE_SUGERIDA_PADRAO } from './sugestao-fechamento';
  import SugestaoForca from './SugestaoForca.svelte';

  interface Props {
    /** O que a tela precisa da sessão de dados (injetável nos testes). */
    fonte: {
      lerCache: (opcoes: OpcoesSincronizacao) => Promise<ResultadoCache | null>;
      garantir: (opcoes: OpcoesSincronizacao) => Promise<ResultadoGarantia>;
    };
    /** Meus jogos (banco separado do cache de dados). */
    jogos: RepositorioJogos;
  }

  let { fonte, jogos }: Props = $props();

  const t = textos.fechamento.tela;
  /** Quantos jogos a lista mostra de cada vez (o conjunto pode passar de mil). */
  const PASSO_LISTA = 100;
  // Escolhas da visita anterior à tela (ao trocar de seção a tela é desmontada).
  const anterior = lerEstadoFechamento();

  let loteria = $state<Slug>(
    loteriaDoHash(location.hash) ?? lerLoteriaGuardada() ?? LOTERIA_PADRAO,
  );
  const disponivel = $derived(loteria === 'lotofacil');

  const opcoesLoteria: readonly OpcaoSegmentada<Slug>[] = SLUGS.map((slug) => ({
    valor: slug,
    rotulo: textos.loterias[slug],
  }));
  const opcoesCobertura: readonly OpcaoSegmentada<string>[] = Array.from(
    { length: COBERTURA_MAXIMA - COBERTURA_MINIMA + 1 },
    (_, i) => ({
      valor: String(COBERTURA_MINIMA + i),
      rotulo: t.cobertura.opcao(COBERTURA_MINIMA + i),
    }),
  );

  // Escolhas da pessoa.
  let universo = $state<number[]>([...(anterior?.universo ?? [])]);
  let cobertura = $state(anterior?.cobertura ?? String(COBERTURA_MAXIMA));
  let fixas = $state<number[]>([...(anterior?.fixas ?? [])]);
  let juntos = $state<number[][]>((anterior?.juntos ?? []).map((g) => [...g]));
  let limitados = $state<GrupoLimitado[]>(
    (anterior?.limitados ?? []).map((g) => ({ dezenas: [...g.dezenas], maximo: g.maximo })),
  );
  let regra = $state<RegraMoldura>({ ...(anterior?.regra ?? REGRA_MOLDURA_PADRAO) });
  let quantidadeSugestao = $state(anterior?.quantidadeSugestao ?? QUANTIDADE_SUGERIDA_PADRAO);
  let sugestaoUsada = $state(anterior?.sugestaoUsada ?? false);
  let rascunhoJunto = $state<number[]>([]);
  let rascunhoLimitado = $state<number[]>([]);
  let limiteEscolhido = $state(1);

  // Guarda as escolhas a cada mudança (só em memória, como o rascunho de jogo).
  $effect(() => {
    guardarEstadoFechamento({
      universo: $state.snapshot(universo),
      cobertura,
      fixas: $state.snapshot(fixas),
      juntos: $state.snapshot(juntos),
      limitados: $state.snapshot(limitados),
      regra: $state.snapshot(regra),
      quantidadeSugestao,
      sugestaoUsada,
    });
  });

  // Execução. `resultado` só descreve a última escolha calculada: qualquer edição o apaga.
  let calculando = $state(false);
  let cancelando = $state(false);
  let progresso = $state.raw<ProgressoFechamento | null>(null);
  let resultado = $state.raw<ResultadoFechamento | null>(null);
  let aviso = $state<string | null>(null);
  let erro = $state<string | null>(null);
  let visiveis = $state(PASSO_LISTA);
  let controle: AbortController | null = null;
  // Conferência do conjunto contra o histórico (9.5): a lista mostra o melhor resultado de cada jogo.
  let resumo = $state.raw<ResumoDoConjunto | null>(null);

  /** As 25 dezenas: os seletores de grupo oferecem todas, estejam ou não no universo. */
  const TODAS_AS_DEZENAS = Array.from({ length: DEZENA_MAXIMA }, (_, i) => i + 1);
  const noUniverso = $derived(new Set(universo));
  const contarDentro = (grupo: readonly number[]): number =>
    grupo.filter((d) => noUniverso.has(d)).length;
  /** Fixa fora do universo é contraditória: a tela avisa e bloqueia o cálculo até resolver. */
  const fixasFora = $derived(fixas.filter((d) => !noUniverso.has(d)));
  let semVagaFixa = $state<string | null>(null);

  const noLimite = $derived(universo.length >= UNIVERSO_MAXIMO);
  const universoValido = $derived(
    universo.length >= UNIVERSO_MINIMO && universo.length <= UNIVERSO_MAXIMO,
  );
  const podeCalcular = $derived(universoValido && fixasFora.length === 0);
  const mensagemUniverso = $derived(
    universo.length === 0
      ? t.universo.vazio(UNIVERSO_MINIMO, UNIVERSO_MAXIMO)
      : universo.length < UNIVERSO_MINIMO
        ? t.universo.faltam(UNIVERSO_MINIMO - universo.length, UNIVERSO_MINIMO)
        : null,
  );
  // Máximo de um grupo limitado: de 0 até uma dezena a menos que o grupo (igual ao tamanho não limita nada).
  const maximoLimite = $derived(Math.max(0, rascunhoLimitado.length - 1));
  const limiteEfetivo = $derived(Math.min(limiteEscolhido, maximoLimite));
  const opcoesLimite = $derived(Array.from({ length: maximoLimite + 1 }, (_, i) => i));

  const pedido = $derived.by((): PedidoFechamento => {
    const faixas = faixasDaRegra(regra);
    const restricoes = {
      ...(faixas.length > 0
        ? { faixas: faixas.map((f) => ({ ...f, dezenas: [...f.dezenas] })) }
        : {}),
      ...(fixas.length > 0 ? { fixas: [...fixas] } : {}),
      ...(juntos.length > 0 ? { juntos: juntos.map((g) => [...g]) } : {}),
      ...(limitados.length > 0
        ? { limitados: limitados.map((g) => ({ dezenas: [...g.dezenas], maximo: g.maximo })) }
        : {}),
    };
    return { universo: [...universo], cobertura: Number(cobertura), restricoes };
  });

  // Regra Moldura e miolo (9.7). A faixa do miolo é a espelhada da moldura (15 - m).
  const mioloDaRegra = $derived(faixaEspelhada(regra));
  const opcoesDezenas = Array.from({ length: DEZENAS_POR_JOGO + 1 }, (_, i) => i);
  const viabilidade = $derived(
    regra.ativa && universo.length > 0
      ? avaliarFaixa(universo, { dezenas: MOLDURA, minimo: regra.minimo, maximo: regra.maximo })
      : null,
  );
  // Histórico só do cache (nada de rede aqui): sem ele, a tela só omite o percentual.
  let historico = $state.raw<readonly ConcursoHistorico[] | null>(null);
  let historicoLido = $state(false);
  let baixandoHistorico = $state(false);
  let falhaHistorico = $state(false);
  const percentual = $derived(
    regra.ativa && historico !== null && regra.minimo <= regra.maximo
      ? percentualHistorico(historico, regra.minimo, regra.maximo)
      : null,
  );
  const percentualTexto = $derived(
    percentual === null
      ? null
      : ((percentual.dentro / percentual.totalConcursos) * 100).toLocaleString('pt-BR', {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        }),
  );
  /** Regra com que o resultado mostrado foi calculado (vai no cabeçalho do .txt). */
  let regraDoResultado = $state.raw<string | null>(null);

  /** Pedido da pessoa (botão): só então o histórico é baixado, se ainda não está guardado. */
  async function baixarHistorico(): Promise<void> {
    if (baixandoHistorico) return;
    baixandoHistorico = true;
    falhaHistorico = false;
    try {
      const garantia = await fonte.garantir({ arquivos: ['historico'], loterias: ['lotofacil'] });
      const concursos = garantia.cache?.loterias['lotofacil']?.dados?.historico?.concursos ?? [];
      historico = concursos.length > 0 ? concursos : null;
      falhaHistorico = historico === null;
    } catch {
      falhaHistorico = true;
    } finally {
      baixandoHistorico = false;
    }
  }

  function mudarRegra(nova: Partial<RegraMoldura>): void {
    editou();
    regra = { ...regra, ...nova };
  }

  const doResultado = $derived.by(() => {
    if (resultado === null) return null;
    const verificada = resultado.verificacao.cobertura;
    const comparacao =
      verificada === null || verificada < resultado.coberturaPedida
        ? ('reduzida' as const)
        : verificada > resultado.coberturaPedida
          ? ('acima' as const)
          : ('igual' as const);
    return {
      verificada,
      comparacao,
      jogos: resultado.jogos.slice(0, visiveis),
    };
  });

  const ordenar = (lista: number[]): number[] => lista.toSorted((a, b) => a - b);
  const formatar = formatarDezenas;
  const alternarEm = (lista: number[], dezena: number): number[] =>
    lista.includes(dezena) ? lista.filter((d) => d !== dezena) : ordenar([...lista, dezena]);

  /** Toda edição apaga o resultado e as mensagens: eles falavam da escolha anterior. */
  function editou(): void {
    semVagaFixa = null;
    resultado = null;
    resumo = null;
    aviso = null;
    erro = null;
  }

  /**
   * Fixa: precisa estar no universo. Marcar uma de fora a leva ao universo se houver vaga; sem vaga,
   * a marca é recusada com aviso (decisão do usuário 2026-11-25).
   */
  function alternarFixa(dezena: number): void {
    editou();
    if (fixas.includes(dezena)) {
      fixas = fixas.filter((d) => d !== dezena);
      return;
    }
    if (!noUniverso.has(dezena)) {
      if (noLimite) {
        semVagaFixa = t.grupos.fixas.semVaga(dezena, UNIVERSO_MAXIMO);
        return;
      }
      universo = ordenar([...universo, dezena]);
    }
    fixas = ordenar([...fixas, dezena]);
  }

  // Mudar o universo NÃO mexe em fixas nem grupos (decisão do usuário 2026-11-25): o que ficou
  // fora do universo só deixa de contar (fixa fora do universo bloqueia o cálculo, com aviso).
  function alternarUniverso(dezena: number): void {
    editou();
    if (!universo.includes(dezena)) {
      if (noLimite) return;
      universo = ordenar([...universo, dezena]);
      return;
    }
    universo = universo.filter((d) => d !== dezena);
  }

  function limparUniverso(): void {
    editou();
    universo = [];
    sugestaoUsada = false;
  }

  // Sugestão pela Força (9.4): tudo vira escolha comum, editável como se fosse manual.
  function aplicarSugestao(dezenas: readonly number[]): void {
    editou();
    universo = ordenar([...dezenas]);
  }

  function usarComoJunto(dezenas: readonly number[]): void {
    editou();
    juntos = [...juntos, [...dezenas]];
  }

  function usarComoLimitado(dezenas: readonly number[], maximo: number): void {
    editou();
    limitados = [...limitados, { dezenas: [...dezenas], maximo }];
  }

  function adicionarJunto(): void {
    if (rascunhoJunto.length < 2) return;
    editou();
    juntos = [...juntos, [...rascunhoJunto]];
    rascunhoJunto = [];
  }

  function adicionarLimitado(): void {
    if (rascunhoLimitado.length < 1) return;
    editou();
    limitados = [...limitados, { dezenas: [...rascunhoLimitado], maximo: limiteEfetivo }];
    rascunhoLimitado = [];
  }

  function trocarLoteria(slug: Slug): void {
    if (slug === loteria) return;
    loteria = slug;
    gravarLoteriaGuardada(slug);
    // replaceState: não polui o histórico nem dispara hashchange.
    history.replaceState(history.state, '', hashDoFechamento(slug));
  }

  function aoMudarHash(): void {
    if (rotaDoHash(location.hash) !== 'conferir') return;
    if (secaoConferirDoHash(location.hash) !== 'fechamento') return;
    const daUrl = loteriaDoHash(location.hash);
    if (daUrl !== null && daUrl !== loteria) loteria = daUrl;
  }

  async function calcular(): Promise<void> {
    if (calculando || !podeCalcular) return;
    const meu = new AbortController();
    controle = meu;
    calculando = true;
    cancelando = false;
    progresso = null;
    aviso = null;
    erro = null;
    resumo = null; // a conferência era do resultado que sai de cena
    const anteriorResultado = resultado;
    const regraUsada = regra.ativa ? descricaoDaRegra(regra) : null;
    try {
      const saida = await executarFechamento(pedido, {
        sinal: meu.signal,
        aoProgredir: (p) => (progresso = p),
      });
      if (controle !== meu) return; // a tela foi fechada durante o cálculo
      if (saida.estado === 'concluido') {
        resultado = saida.resultado;
        regraDoResultado = regraUsada;
        visiveis = PASSO_LISTA;
      } else if (saida.estado === 'cancelado') {
        resultado = anteriorResultado; // cancelar devolve a tela ao estado anterior
        aviso = saida.aviso;
      } else {
        resultado = anteriorResultado;
        erro = saida.aviso;
      }
    } catch (e) {
      if (controle !== meu) return;
      resultado = anteriorResultado;
      erro = e instanceof ErroFechamento ? e.message : textos.fechamento.execucao.falhou;
    } finally {
      if (controle === meu) {
        controle = null;
        calculando = false;
        cancelando = false;
        progresso = null;
      }
    }
  }

  function cancelar(): void {
    if (controle === null) return;
    cancelando = true;
    controle.abort();
  }

  onMount(() => {
    let ativo = true;
    void (async () => {
      try {
        const cache = await fonte.lerCache({ arquivos: ['historico'], loterias: ['lotofacil'] });
        if (!ativo) return;
        const concursos = cache?.loterias['lotofacil']?.dados?.historico?.concursos ?? [];
        historico = concursos.length > 0 ? concursos : null;
      } catch {
        if (ativo) historico = null;
      } finally {
        if (ativo) historicoLido = true;
      }
    })();
    return () => {
      ativo = false;
      // Sair da tela encerra o cálculo (o worker é terminado) e ignora a resposta.
      const meu = controle;
      controle = null;
      meu?.abort();
    };
  });

  const textoProgresso = $derived(
    progresso === null
      ? textos.fechamento.execucao.etapas.preparando
      : textos.fechamento.execucao.progresso(
          textos.fechamento.execucao.etapas[progresso.etapa],
          Math.round(progresso.fracao * 100),
          progresso.jogos,
        ),
  );
</script>

<svelte:window onhashchange={aoMudarHash} />

<h2 id="titulo-aba">{t.titulo}</h2>
<p class="subtitulo">{t.subtitulo}</p>

<div class="pilha">
  <div class="controle">
    <Segmentado
      opcoes={opcoesLoteria}
      valor={loteria}
      rotuloGrupo={t.rotuloLoteria}
      aoMudar={trocarLoteria}
    />
  </div>

  {#if !disponivel}
    <Aviso>{t.indisponivel(textos.loterias[loteria])}</Aviso>
    <div class="acoes">
      <button type="button" class="botao" onclick={() => trocarLoteria('lotofacil')}>
        {t.irParaLotofacil}
      </button>
    </div>
  {:else}
    <p class="texto">{t.explicacao}</p>

    <fieldset class="formulario" disabled={calculando}>
      <SugestaoForca
        {fonte}
        {universo}
        {juntos}
        {limitados}
        ocupado={calculando}
        bind:quantidade={quantidadeSugestao}
        bind:usada={sugestaoUsada}
        aoSugerir={aplicarSugestao}
        aoUsarJunto={usarComoJunto}
        aoUsarLimitado={usarComoLimitado}
      />

      <Cartao variante="contorno" titulo={t.universo.titulo}>
        <div class="volante">
          <Volante
            {loteria}
            modo="selecao"
            selecionadas={universo}
            aoAlternar={alternarUniverso}
            bloquearNovas={noLimite}
          />
        </div>
        <div class="rodape">
          <div class="contador" role="status">
            <p class="marcadas">{t.universo.contador(universo.length)}</p>
            {#if mensagemUniverso !== null}
              <p class="mensagem destaque">{mensagemUniverso}</p>
            {/if}
            {#if noLimite}
              <p class="mensagem">{t.universo.limite(UNIVERSO_MAXIMO)}</p>
            {/if}
          </div>
          <button
            type="button"
            class="botao"
            disabled={universo.length === 0}
            onclick={limparUniverso}
          >
            {t.universo.limpar}
          </button>
        </div>
      </Cartao>

      <Cartao variante="contorno" titulo={t.cobertura.titulo}>
        <div class="controle">
          <Segmentado
            opcoes={opcoesCobertura}
            bind:valor={cobertura}
            rotuloGrupo={t.cobertura.rotuloGrupo}
            aoMudar={editou}
          />
        </div>
        <p class="mensagem ajuda">{t.cobertura.ajuda(Number(cobertura))}</p>
      </Cartao>

      <Cartao variante="contorno" titulo={t.regra.titulo}>
        <p class="mensagem">{t.regra.ajuda}</p>
        <label class="marcar">
          <input
            type="checkbox"
            checked={regra.ativa}
            onchange={(e) => mudarRegra({ ativa: e.currentTarget.checked })}
          />
          <span>{t.regra.usar}</span>
        </label>
        {#if regra.ativa}
          <div class="faixas">
            <p class="mensagem">{t.regra.moldura(formatar(MOLDURA))}</p>
            <p class="mensagem">{t.regra.miolo(formatar(MIOLO))}</p>
            <fieldset class="faixa">
              <legend>{t.regra.grupoFaixa}</legend>
              <label class="campo">
                <span>{t.regra.rotuloMolduraMinimo}</span>
                <select
                  value={String(regra.minimo)}
                  onchange={(e) => mudarRegra({ minimo: Number(e.currentTarget.value) })}
                >
                  {#each opcoesDezenas as n (n)}
                    <option value={String(n)}>{n}</option>
                  {/each}
                </select>
              </label>
              <label class="campo">
                <span>{t.regra.rotuloMolduraMaximo}</span>
                <select
                  value={String(regra.maximo)}
                  onchange={(e) => mudarRegra({ maximo: Number(e.currentTarget.value) })}
                >
                  {#each opcoesDezenas as n (n)}
                    <option value={String(n)}>{n}</option>
                  {/each}
                </select>
              </label>
              <label class="campo">
                <span>{t.regra.rotuloMioloMinimo}</span>
                <select
                  value={String(mioloDaRegra.minimo)}
                  onchange={(e) =>
                    mudarRegra({ maximo: DEZENAS_POR_JOGO - Number(e.currentTarget.value) })}
                >
                  {#each opcoesDezenas as n (n)}
                    <option value={String(n)}>{n}</option>
                  {/each}
                </select>
              </label>
              <label class="campo">
                <span>{t.regra.rotuloMioloMaximo}</span>
                <select
                  value={String(mioloDaRegra.maximo)}
                  onchange={(e) =>
                    mudarRegra({ minimo: DEZENAS_POR_JOGO - Number(e.currentTarget.value) })}
                >
                  {#each opcoesDezenas as n (n)}
                    <option value={String(n)}>{n}</option>
                  {/each}
                </select>
              </label>
            </fieldset>
            <p class="mensagem">{t.regra.espelho}</p>
            <div role="status" class="estado-regra">
              {#if viabilidade !== null && !viabilidade.viavel}
                <Aviso tipo="erro">{t.regra.inviavel(viabilidade.detalhe)}</Aviso>
              {:else if viabilidade !== null}
                <p class="mensagem destaque">
                  {viabilidade.efetivoMinimo <= viabilidade.possivelMinimo &&
                  viabilidade.efetivoMaximo >= viabilidade.possivelMaximo
                    ? t.regra.semEfeito
                    : t.regra.resumoUniverso(viabilidade.efetivoMinimo, viabilidade.efetivoMaximo)}
                </p>
              {/if}
            </div>
            <section class="historico" aria-labelledby="titulo-regra-historico">
              <h4 id="titulo-regra-historico">{t.regra.historico.titulo}</h4>
              {#if percentual !== null && percentualTexto !== null}
                <p class="mensagem" role="status">
                  {t.regra.historico.percentual(
                    percentualTexto,
                    percentual.dentro,
                    percentual.totalConcursos,
                  )}
                </p>
              {:else if historicoLido && historico === null}
                <p class="mensagem" role="status">
                  {falhaHistorico ? t.regra.historico.falhou : t.regra.historico.semHistorico}
                </p>
                <button
                  type="button"
                  class="botao"
                  disabled={baixandoHistorico}
                  onclick={() => void baixarHistorico()}
                >
                  {baixandoHistorico ? t.regra.historico.baixando : t.regra.historico.baixar}
                </button>
              {/if}
            </section>
          </div>
        {/if}
      </Cartao>

      <Cartao variante="contorno" titulo={t.grupos.titulo}>
        <p class="mensagem">{t.grupos.ajuda}</p>
        <p class="mensagem">{t.grupos.legendaFora}</p>
        <!-- Fixas -->
        <section class="grupo" aria-labelledby="titulo-fixas">
          <h4 id="titulo-fixas">{t.grupos.fixas.titulo}</h4>
          <p class="mensagem">{t.grupos.fixas.ajuda}</p>
          <SeletorDezenas
            dezenas={TODAS_AS_DEZENAS}
            {universo}
            marcadas={fixas}
            rotulo={t.grupos.fixas.rotuloSeletor}
            aoAlternar={alternarFixa}
          />
          <div role="status" class="estado-regra">
            <p class="mensagem">{t.grupos.fixas.resumo(fixas.length)}</p>
            {#if semVagaFixa !== null}
              <p class="mensagem destaque">{semVagaFixa}</p>
            {/if}
            {#if fixasFora.length > 0}
              <Aviso tipo="erro">{t.grupos.fixas.foraDoUniverso(formatar(fixasFora))}</Aviso>
            {/if}
          </div>
        </section>

        <!-- Grupos juntos -->
        <section class="grupo" aria-labelledby="titulo-juntos">
          <h4 id="titulo-juntos">{t.grupos.juntos.titulo}</h4>
          <p class="mensagem">{t.grupos.juntos.ajuda}</p>
          {#if juntos.length === 0}
            <p class="mensagem">{t.grupos.nenhum}</p>
          {:else}
            <ul class="lista-grupos">
              {#each juntos as grupo, i (i)}
                {@const descricao = t.grupos.juntos.descricao(formatar(grupo))}
                {@const dentro = contarDentro(grupo)}
                <li>
                  <span class="descricao">{descricao}</span>
                  {#if dentro < 2}
                    <span class="situacao">{t.grupos.situacao.juntoPoucas(dentro)}</span>
                  {:else if dentro < grupo.length}
                    <span class="situacao"
                      >{t.grupos.situacao.juntoParcial(dentro, grupo.length)}</span
                    >
                  {/if}
                  <button
                    type="button"
                    class="botao pequeno"
                    aria-label={t.grupos.removerRotulo(descricao)}
                    onclick={() => {
                      editou();
                      juntos = juntos.filter((_, k) => k !== i);
                    }}
                  >
                    {t.grupos.remover}
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
          <SeletorDezenas
            dezenas={TODAS_AS_DEZENAS}
            {universo}
            marcadas={rascunhoJunto}
            rotulo={t.grupos.juntos.rotuloSeletor}
            aoAlternar={(d) => (rascunhoJunto = alternarEm(rascunhoJunto, d))}
          />
          <div class="rodape">
            <p class="mensagem" role="status">
              {rascunhoJunto.length < 2
                ? t.grupos.minimoJunto
                : t.grupos.marcadasNoRascunho(rascunhoJunto.length)}
              {#if rascunhoJunto.length > contarDentro(rascunhoJunto)}
                {t.grupos.foraNoRascunho(rascunhoJunto.length - contarDentro(rascunhoJunto))}
              {/if}
            </p>
            <button
              type="button"
              class="botao"
              disabled={rascunhoJunto.length < 2}
              onclick={adicionarJunto}
            >
              {t.grupos.juntos.adicionar}
            </button>
          </div>
        </section>

        <!-- Grupos limitados -->
        <section class="grupo" aria-labelledby="titulo-limitados">
          <h4 id="titulo-limitados">{t.grupos.limitados.titulo}</h4>
          <p class="mensagem">{t.grupos.limitados.ajuda}</p>
          {#if limitados.length === 0}
            <p class="mensagem">{t.grupos.nenhum}</p>
          {:else}
            <ul class="lista-grupos">
              {#each limitados as grupo, i (i)}
                {@const descricao = t.grupos.limitados.descricao(
                  formatar(grupo.dezenas),
                  grupo.maximo,
                )}
                {@const dentro = contarDentro(grupo.dezenas)}
                <li>
                  <span class="descricao">{descricao}</span>
                  {#if dentro === 0}
                    <span class="situacao">{t.grupos.situacao.limitadoNenhuma}</span>
                  {:else if dentro < grupo.dezenas.length}
                    <span class="situacao"
                      >{t.grupos.situacao.limitadoParcial(dentro, grupo.dezenas.length)}</span
                    >
                  {/if}
                  <button
                    type="button"
                    class="botao pequeno"
                    aria-label={t.grupos.removerRotulo(descricao)}
                    onclick={() => {
                      editou();
                      limitados = limitados.filter((_, k) => k !== i);
                    }}
                  >
                    {t.grupos.remover}
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
          <SeletorDezenas
            dezenas={TODAS_AS_DEZENAS}
            {universo}
            marcadas={rascunhoLimitado}
            rotulo={t.grupos.limitados.rotuloSeletor}
            aoAlternar={(d) => (rascunhoLimitado = alternarEm(rascunhoLimitado, d))}
          />
          <div class="rodape">
            <label class="campo">
              <span>{t.grupos.limitados.rotuloLimite}</span>
              <select
                value={String(limiteEfetivo)}
                disabled={rascunhoLimitado.length < 1}
                onchange={(e) => (limiteEscolhido = Number(e.currentTarget.value))}
              >
                {#each opcoesLimite as n (n)}
                  <option value={String(n)}>{n}</option>
                {/each}
              </select>
            </label>
          </div>
          <div class="rodape">
            <p class="mensagem" role="status">
              {rascunhoLimitado.length < 1
                ? t.grupos.minimoLimitado
                : t.grupos.marcadasNoRascunho(rascunhoLimitado.length)}
              {#if rascunhoLimitado.length > contarDentro(rascunhoLimitado)}
                {t.grupos.foraNoRascunho(rascunhoLimitado.length - contarDentro(rascunhoLimitado))}
              {/if}
            </p>
            <button
              type="button"
              class="botao"
              disabled={rascunhoLimitado.length < 1}
              onclick={adicionarLimitado}
            >
              {t.grupos.limitados.adicionar}
            </button>
          </div>
        </section>
      </Cartao>
    </fieldset>

    <!-- Calcular / progresso / cancelar -->
    <div class="calculo">
      {#if calculando}
        <div class="progresso" aria-busy="true">
          <p class="mensagem" role="status">{textoProgresso}</p>
          <progress
            max="100"
            value={progresso === null ? 0 : Math.round(progresso.fracao * 100)}
            aria-label={textoProgresso}
          ></progress>
          <button type="button" class="botao" disabled={cancelando} onclick={cancelar}>
            {cancelando
              ? textos.fechamento.execucao.cancelando
              : textos.fechamento.execucao.cancelar}
          </button>
        </div>
      {:else}
        <button type="button" class="botao principal" disabled={!podeCalcular} onclick={calcular}>
          {t.calcular}
        </button>
        {#if !universoValido}
          <p class="mensagem">{t.calcularBloqueado}</p>
        {:else if fixasFora.length > 0}
          <p class="mensagem">{t.calcularBloqueadoFixas}</p>
        {/if}
      {/if}
    </div>

    {#if aviso !== null}
      <p class="mensagem destaque" role="status">{aviso}</p>
    {/if}
    {#if erro !== null}
      <Aviso tipo="erro">{erro}</Aviso>
    {/if}

    {#if resultado !== null && doResultado !== null && !calculando}
      <Cartao variante="elevado" titulo={t.resultado.titulo}>
        <p class="total">{t.resultado.jogos(resultado.jogos.length)}</p>
        <dl class="coberturas">
          <div>
            <dt>{t.resultado.pedida(resultado.coberturaPedida)}</dt>
          </div>
          <div data-comparacao={doResultado.comparacao}>
            <dt>
              {doResultado.verificada === null
                ? t.resultado.verificadaNenhuma
                : t.resultado.verificada(doResultado.verificada)}
            </dt>
            <dd>
              <span class="marca" aria-hidden="true"
                >{doResultado.comparacao === 'igual' ? '✓' : '!'}</span
              >
              {t.resultado[doResultado.comparacao]}
            </dd>
          </div>
        </dl>
        <p class="mensagem">
          {doResultado.verificada === null
            ? t.resultado.detalheNenhuma(
                resultado.verificacao.piorAcerto,
                resultado.verificacao.sorteiosVerificados,
              )
            : t.resultado.detalheVerificada(
                doResultado.verificada,
                resultado.verificacao.sorteiosVerificados,
              )}
        </p>
        {#each resultado.avisos as a (a.codigo)}
          <div class="aviso-resultado">
            <Aviso>{a.mensagem}</Aviso>
          </div>
        {/each}
        {#if regraDoResultado !== null}
          <p class="mensagem">{t.resultado.regraAplicada(regraDoResultado)}</p>
        {/if}
        <p class="mensagem metodo">{t.metodo}</p>

        <SaidaFechamento {resultado} {fonte} {jogos} regra={regraDoResultado} bind:resumo />

        <h3 class="lista-titulo">{t.resultado.listaTitulo}</h3>
        <ol class="jogos">
          {#each doResultado.jogos as jogo, i (i)}
            {@const melhor = resumo?.porJogo[i] ?? null}
            <li>
              <span class="indice">{t.resultado.jogoItem(i + 1)}</span>
              <span class="dezenas">{formatar(jogo)}</span>
              {#if melhor !== null}
                <span class="melhor">{textos.jogos.melhor(melhor.acertos, melhor.concurso)}</span>
              {/if}
            </li>
          {/each}
        </ol>
        <p class="mensagem" role="status">
          {t.resultado.mostrando(doResultado.jogos.length, resultado.jogos.length)}
        </p>
        {#if doResultado.jogos.length < resultado.jogos.length}
          <button type="button" class="botao" onclick={() => (visiveis += PASSO_LISTA)}>
            {t.resultado.mostrarMais}
          </button>
        {/if}
      </Cartao>
    {/if}
  {/if}

  <Aviso>{textos.avisos.naoPreveFechamento} {textos.avisos.jogoResponsavel}</Aviso>
</div>

<style>
  h2 {
    font: var(--fonte-titulo-g);
  }
  h4 {
    font: var(--fonte-titulo-m);
  }
  .subtitulo {
    margin-top: var(--esp-1);
    color: var(--cor-texto-var);
    font: var(--fonte-corpo-m);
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
  .texto {
    font: var(--fonte-corpo-m);
  }
  .formulario {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--esp-3);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  .volante {
    margin-top: var(--esp-3);
    max-width: 30rem;
  }
  .rodape {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--esp-3);
    margin-top: var(--esp-3);
  }
  .contador {
    flex: 1 1 14rem;
    display: grid;
    gap: var(--esp-1);
    min-width: 0;
  }
  .marcadas {
    font: var(--fonte-titulo-m);
    font-variant-numeric: tabular-nums;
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
  .ajuda {
    margin-top: var(--esp-2);
  }
  .grupo {
    display: grid;
    gap: var(--esp-2);
    margin-top: var(--esp-4);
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
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--esp-2);
    padding: var(--esp-2) var(--esp-3);
    border: 1px solid var(--cor-contorno-var);
    border-radius: var(--raio-m);
  }
  .situacao {
    flex: 1 1 100%;
    min-width: 0;
    color: var(--cor-texto-var);
    font: var(--fonte-corpo-m);
    overflow-wrap: anywhere;
  }
  .descricao {
    flex: 1 1 12rem;
    min-width: 0;
    font: var(--fonte-corpo-m);
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  .marcar {
    display: flex;
    align-items: center;
    gap: var(--esp-3);
    min-height: var(--alvo-minimo);
    margin-top: var(--esp-3);
    font: var(--fonte-rotulo-g);
    cursor: pointer;
  }
  .marcar input {
    flex: none;
    width: 1.5rem;
    height: 1.5rem;
    accent-color: var(--cor-primaria);
  }
  .faixas {
    display: grid;
    gap: var(--esp-2);
    margin-top: var(--esp-2);
  }
  .faixa {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr));
    gap: var(--esp-3);
    min-width: 0;
    margin: 0;
    padding: var(--esp-3);
    border: 1px solid var(--cor-contorno-var);
    border-radius: var(--raio-m);
  }
  .faixa legend {
    padding: 0 var(--esp-1);
    font: var(--fonte-rotulo-g);
  }
  .estado-regra {
    display: grid;
    gap: var(--esp-2);
  }
  .historico {
    display: grid;
    gap: var(--esp-1);
    padding-top: var(--esp-2);
    border-top: 1px solid var(--cor-contorno-var);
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
  .acoes {
    display: flex;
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
  .calculo {
    display: grid;
    gap: var(--esp-2);
    justify-items: start;
  }
  .progresso {
    display: grid;
    gap: var(--esp-2);
    justify-items: start;
    width: 100%;
  }
  progress {
    width: 100%;
    max-width: 26rem;
    height: 0.75rem;
    accent-color: var(--cor-primaria);
  }

  /* Resultado */
  .total {
    font: var(--fonte-titulo-g);
    font-variant-numeric: tabular-nums;
  }
  .coberturas {
    display: grid;
    gap: var(--esp-2);
    margin: var(--esp-3) 0;
  }
  .coberturas div {
    display: grid;
    gap: var(--esp-1);
  }
  .coberturas dt {
    font: var(--fonte-titulo-m);
  }
  .coberturas dd {
    margin: 0;
    font: var(--fonte-rotulo-g);
  }
  /* Reduzida ou sem cobertura: contorno grosso e "!" além da cor. */
  .coberturas [data-comparacao='reduzida'] {
    padding: var(--esp-2) var(--esp-3);
    border: 2px solid var(--cor-erro);
    border-left-width: 0.375rem;
    border-radius: var(--raio-m);
  }
  .marca {
    display: inline-grid;
    place-items: center;
    width: 1.25rem;
    aspect-ratio: 1;
    border-radius: var(--raio-cheio);
    background: var(--cor-primaria);
    color: var(--cor-sobre-primaria);
    font-size: 0.75rem;
    font-weight: 700;
  }
  [data-comparacao='reduzida'] .marca {
    background: var(--cor-erro);
    color: var(--cor-cont-altissimo);
  }
  .aviso-resultado {
    margin-top: var(--esp-3);
  }
  .metodo {
    margin-top: var(--esp-3);
  }
  .lista-titulo {
    margin-top: var(--esp-4);
    font: var(--fonte-titulo-m);
  }
  .jogos {
    display: grid;
    gap: var(--esp-1);
    margin: var(--esp-2) 0;
    padding: 0;
    list-style: none;
  }
  .jogos li {
    display: grid;
    gap: 0.125rem;
    padding: var(--esp-2) 0;
    border-bottom: 1px solid var(--cor-contorno-var);
    min-width: 0;
  }
  .indice {
    color: var(--cor-texto-var);
    font: var(--fonte-rotulo-m);
  }
  .melhor {
    color: var(--cor-texto-var);
    font: var(--fonte-corpo-m);
    overflow-wrap: anywhere;
  }
  .dezenas {
    font: var(--fonte-corpo-m);
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.02em;
    overflow-wrap: anywhere;
  }
</style>
