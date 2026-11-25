<script lang="ts">
  import BolaDezena from '../componentes/BolaDezena.svelte';
  import { textos } from '../lib/textos';

  interface Props {
    /** Dezenas oferecidas (em ordem crescente). */
    dezenas: readonly number[];
    marcadas: readonly number[];
    /** Universo atual: as dezenas oferecidas que não estão nele levam a marca de texto "fora". */
    universo?: readonly number[];
    /** Nome do grupo para leitor de tela. */
    rotulo: string;
    aoAlternar: (dezena: number) => void;
  }

  let { dezenas, marcadas, universo, rotulo, aoAlternar }: Props = $props();
  const g = textos.fechamento.tela.grupos;
  const marcadasSet = $derived(new Set(marcadas));
  const universoSet = $derived(universo === undefined ? null : new Set(universo));
</script>

<!-- Cada bola é botão (alvo de 44 px) com ✓ quando marcada; dezena fora do universo leva "fora" em texto. -->
<div class="grade" role="group" aria-label={rotulo}>
  {#each dezenas as numero (numero)}
    {@const fora = universoSet !== null && !universoSet.has(numero)}
    <div class="celula" data-fora={fora ? '' : undefined}>
      <BolaDezena
        {numero}
        tamanho="m"
        estado={marcadasSet.has(numero) ? 'selecionada' : 'neutra'}
        rotulo={fora ? g.dezenaForaRotulo(numero) : undefined}
        {aoAlternar}
      />
      {#if fora}<span class="fora" aria-hidden="true">{g.foraMarca}</span>{/if}
    </div>
  {/each}
</div>

<style>
  .grade {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(3rem, 1fr));
    gap: var(--esp-1);
    justify-items: center;
  }
  .celula {
    display: grid;
    justify-items: center;
    align-content: start;
    min-width: 0;
    /* Reserva a linha da marca em todas as células: a grade não "pula" quando o universo muda. */
    min-height: calc(var(--alvo-minimo) + 1rem);
    border: 1px solid transparent; /* mesmo tamanho com ou sem o tracejado: a grade não desalinha */
    border-radius: var(--raio-m);
  }
  /* Além do texto "fora", o contorno tracejado distingue a célula sem depender de cor. */
  .celula[data-fora] {
    border: 1px dashed var(--cor-contorno);
    border-radius: var(--raio-m);
  }
  .fora {
    color: var(--cor-texto-var);
    font: var(--fonte-rotulo-m);
    line-height: 1rem;
  }
</style>
