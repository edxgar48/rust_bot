<script lang="ts">
  import Icone from './Icone.svelte';

  interface Props {
    /** Rótulo acessível (a ação: abrir a Entenda). */
    rotulo: string;
    /** Destino (hash da Entenda). */
    href: string;
    /** `true` quando a tela aberta é a do destino: marca aria-current e o fundo. */
    ativo: boolean;
  }

  let { rotulo, href, ativo }: Props = $props();
</script>

<!-- Link (não botão): é navegação por hash, então o botão voltar do navegador funciona. -->
<a class="ajuda" {href} aria-label={rotulo} aria-current={ativo ? 'page' : undefined}>
  <Icone nome="entenda" />
</a>

<style>
  .ajuda {
    display: inline-grid;
    place-items: center;
    width: var(--alvo-minimo);
    height: var(--alvo-minimo);
    border-radius: var(--raio-cheio);
    color: var(--cor-texto-var);
  }
  /* Marcada: pílula da aba ativa mais um anel (forma, não só cor) e aria-current. */
  .ajuda[aria-current='page'] {
    background: var(--cor-secundaria-cont);
    color: var(--cor-sobre-secundaria-cont);
    box-shadow: inset 0 0 0 2px currentColor;
  }
</style>
