<script lang="ts">
  import { textos } from '../lib/textos';
  import type { JogoSalvo } from '../jogos/jogo';
  import type { PremiosDoConcurso } from './premios';

  interface Props {
    resumo: PremiosDoConcurso;
    /** Os jogos conferidos (para mostrar nome e dezenas dos premiados). */
    jogos: readonly JogoSalvo[];
  }

  let { resumo, jogos }: Props = $props();

  const t = textos.conferir.premios;
  const dezena2 = (d: number): string => String(d).padStart(2, '0');
  const porId = $derived(new Map(jogos.map((j) => [j.id, j])));
</script>

<section class="premios" aria-label={t.titulo(resumo.concurso)}>
  <h4>{t.titulo(resumo.concurso)}</h4>
  <p class="total">{t.total(resumo.totalPremiados, resumo.totalJogos)}</p>
  <ul class="faixas" aria-label={t.faixas}>
    {#each resumo.faixas as faixa (faixa.acertos)}
      <li class="faixa">
        <p class="cabecalho">
          <strong>{textos.conferir.resultado.acertos(faixa.acertos)}</strong>
          <span>{t.jogos(faixa.total)}</span>
        </p>
        {#if faixa.total === 0}
          <p class="discreto">{t.nenhum}</p>
        {:else}
          <ul class="premiados">
            {#each faixa.jogoIds as id (id)}
              {@const jogo = porId.get(id)}
              {#if jogo}
                <li>
                  <span class="nome">{jogo.nome ?? textos.jogos.semNome}</span>
                  <span class="dezenas">{jogo.dezenas.map(dezena2).join(' ')}</span>
                </li>
              {/if}
            {/each}
            {#if faixa.total > faixa.jogoIds.length}
              <li class="discreto">{t.mais(faixa.total - faixa.jogoIds.length)}</li>
            {/if}
          </ul>
        {/if}
      </li>
    {/each}
  </ul>
  <p class="discreto">{t.nota(resumo.faixaMinima)}</p>
</section>

<style>
  .premios {
    display: grid;
    gap: var(--esp-2);
    padding: var(--esp-4);
    border: 1px solid var(--cor-primaria);
    border-radius: var(--raio-m);
    background: var(--cor-superficie);
  }
  h4 {
    font: var(--fonte-titulo-m);
  }
  .total {
    font: var(--fonte-corpo-m);
    font-weight: 600;
  }
  .faixas {
    display: grid;
    gap: var(--esp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .faixa {
    display: grid;
    gap: var(--esp-1);
    padding: var(--esp-3);
    border-radius: var(--raio-p);
    background: var(--cor-cont-altissimo);
    font: var(--fonte-corpo-m);
    font-variant-numeric: tabular-nums;
  }
  .cabecalho {
    display: flex;
    justify-content: space-between;
    gap: var(--esp-3);
  }
  .premiados {
    display: grid;
    gap: var(--esp-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .premiados li {
    display: flex;
    flex-wrap: wrap;
    gap: var(--esp-1) var(--esp-3);
  }
  .nome {
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .discreto {
    color: var(--cor-texto-var);
    font: var(--fonte-corpo-m);
  }
</style>
