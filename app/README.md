# App Fezinha

Front-end estático (Vite + Svelte 5 + TypeScript estrito). Lê apenas os JSON do
contrato `v1` (`docs/contrato-v1.md`); sem servidor, sem analytics. Plano em
`docs/PLANEJAMENTO-FRONTEND.md`. Fica fora do `cargo build`.

Requisitos: Node 22+ e npm 11+.

## Comandos (a partir de `app/`)

```bash
npm install        # dependências (use npm ci em máquina limpa)
npm run dev        # servidor de desenvolvimento
npm run lint       # ESLint + checagem do Prettier
npm run formatar   # aplica o Prettier
npm run check      # tipos (svelte-check + tsc estrito)
npm test           # Vitest (sem rede)
npm run build      # gera o site estático em dist/
npm run preview    # serve dist/ localmente
```

## Estrutura

- `src/lib/textos.ts`: todos os textos de interface (um só módulo).
- `src/dados/`: camada de dados do contrato v1 (tipos, validação de forma,
  cliente do `index.json` com conferência de SHA-256/bytes, interface de
  armazenamento). URL base em `src/dados/config.ts`.
- Cache e offline (4.3): `src/dados/armazenamento-idb.ts` (IndexedDB direto, sem
  biblioteca; cai para memória com aviso se indisponível), `abertura.ts` (cache
  primeiro, depois sincroniza), `estado-sincronizacao.ts` (estado + texto).
  Service worker (vite-plugin-pwa) só faz precache do app shell; os dados do
  contrato NÃO passam por ele, o cache deles é o IndexedDB com conferência de
  SHA-256. SW existe só no build (`npm run preview`), nunca em `npm run dev`.
- PWA e instalação (8.1): `manifesto.ts` (manifesto, testado em `testes/manifesto.test.ts`; `start_url` e
  `scope` são `./`, sem URL final, então vale em qualquer hospedagem; `orientation: any` porque o app é
  responsivo e tabelas/volantes pedem o aparelho deitado; cores = tokens: `theme_color` #E8EFEC (barra do
  topo), `background_color` #F4FBF8, e `<meta name="theme-color">` claro/escuro em `index.html`). Ícones PNG
  versionados em `public/` (192/512 `any`, 192/512 `maskable` com o desenho dentro da zona segura de 80%,
  `apple-touch-icon.png` 180, `favicon-32.png`, `favicon.ico`), gerados de `arte/Logo_app.png` por
  `py -3.12 scripts/gerar-icones.py` (Pillow); o build NÃO roda o script, só
  rode se a arte mudar. Splash do Android = `background_color` + ícone 512 (sempre claro, mesmo com o aparelho
  escuro); no iOS não há `apple-touch-startup-image`. Lógica de instalação em `src/lib/instalacao.ts` (iOS Safari, modo
  standalone, dispensa em localStorage tolerante a falha, `ControleInstalacao` que guarda o
  `beforeinstallprompt`; criado em `main.ts` para não perder o evento) e `componentes/InstalarApp.svelte`:
  cartão discreto e dispensável na Início (botão "Instalar app" no Android/Chrome; instrução "Compartilhar,
  Adicionar à Tela de Início" no iOS Safari; some se já instalado) e seção "Instalar o app" na Entenda
  (sempre visível, ignora a dispensa). Verificação no Chrome real: `npm run build` e
  `py -3.12 scripts/verificar-pwa.py [pasta_de_capturas]` (precisa de `../publico/v1/index.json`; se faltar,
  `cargo run --bin sync -- exportar`; a URL base é lida de `src/dados/config.ts`) (instalabilidade via CDP, precache de manifesto e
  ícones, abertura offline com dados do cache, aviso do iOS simulado). Não substitui o teste em aparelho:
  instalar de verdade no Android (Chrome) e no iOS (Safari) exige HTTPS e aparelho, e está pendente.
  Também a conferir no aparelho: a tela de abertura do iOS (sem `apple-touch-startup-image` o iOS costuma
  mostrar tela branca). `<meta name="theme-color">` acompanha o tema escolhido no app (`aplicarPreferencia`
  e script inline). `vite.config.ts` importa `./manifesto` sem extensão (sem `allowImportingTsExtensions`).
- Sistema de design (4.4): `src/estilos/tokens.css` (cor claro/escuro, tipografia da
  escala M3, forma, elevação, espaçamento) e `base.css`. Tema automático/claro/escuro:
  `src/lib/tema.ts` (preferência em localStorage, tolerante a falha) aplicada em
  `data-tema` no `<html>`; um script inline em `index.html` evita o flash. Fonte: pilha
  local (Roboto se existir, senão system-ui), sem CDN.
- Componentes em `src/componentes/` (BolaDezena, Volante, Cartao, Aviso, Chip,
  Segmentado, LinhaRanking, BarraNavegacao, SeletorTema, Icone) e lógica pura em
  `volante.ts`, `ranking.ts`, `segmentado.ts`. Catálogo: `npm run dev` e abrir `#catalogo`;
  para vê-lo num build, `npm run build:catalogo && npm run preview:catalogo`
  (`dist-catalogo/`, ignorado pelo git). O build normal não contém o catálogo.
- Telas e rotas (5.1): `src/lib/rotas.ts` (hash `#/inicio`, `#/forca`, `#/conferir`,
  `#/estatisticas`, `#/fechamento`, `#/entenda`; padrão `#/inicio`; puro e testado). A barra tem 5 abas
  (Início, Força, Conferir, Estatísticas, Fechamento); a Entenda (`#/entenda`) abre pelo botão "?" do cabeçalho
  (`componentes/BotaoAjuda.svelte`, link de hash com `aria-current`) e, nela, nenhuma aba fica ativa, `src/lib/datas.ts`
  (AAAA-MM-DD para dd/mm/aaaa sem `Date`), `src/telas/Inicio.svelte` + `inicio.ts` (estado de
  sincronização -> o que a tela mostra). As outras abas são placeholders.
- Tabela de força (5.2): `src/telas/Forca.svelte` + `forca.ts` (visão pura: `tabela_geral` validada ->
  linhas em ordem de posição, subtítulo, perfil/janela e estado). Lê por `sessao.lerCache` (mostra o
  cache na hora) e `sessao.garantir` (`ResultadoGarantia.falha`: `sem_rede` ou `recusado`). Loteria
  escolhida: URL `#/forca?loteria=quina` (vale mais), senão a última escolha em localStorage
  (`lib/loteria-guardada.ts`, tolerante a falha), senão Lotofácil; trocar usa `history.replaceState`
  (sem poluir o histórico). Forma de exibição (Lista/Volante) e dezena aberta
  também ficam na URL (`#/forca?loteria=quina&visao=volante&dezena=20`; precedência URL, depois
  localStorage, depois lista). Ver 5.3 abaixo.
  Os CSV em `testes/fixtures/sync-tabela/` são a saída de `sync tabela <loteria> --perfil padrao_v1`
  (gerada junto das fixtures); regerar com o `sync tabela` quando as fixtures de `publico/v1/` forem
  renovadas.
- Volante e detalhe da dezena (5.3): `componentes/Volante.svelte` em modo leitura com `aoEscolher`
  (cada célula é um botão "Dezena 20, 1º lugar", colorida por uma das 5 faixas iguais de
  `volante.ts`, com legenda). O detalhe é uma folha modal (`componentes/FolhaModal.svelte` + `folha.ts`:
  foco preso, Esc/Fechar/toque no fundo fecham, foco volta à origem; em tela larga vira janela
  centralizada), igual para lista e volante. Abrir faz `pushState` (voltar fecha); aberto direto pela
  URL, Fechar só tira o parâmetro; `dezena` inexistente é ignorada. Conteúdo montado em
  `telas/detalhe-dezena.ts` (puro, testado): índice com 3 casas, variação, evidência (5 graus x 2
  direções, frases em `textos.ts`), janela e os 9 componentes com explicação; `null` vira "sem dados na
  janela" (espaço final nulo = "nunca saiu", porque não depende da janela). A Força não tem mais a prop
  `aoEscolher`: o detalhe é interno.
- Entenda e avisos (5.4): `src/telas/Entenda.svelte` + `entenda.ts` (visão pura). Conteúdo em
  `textos.entenda`; frases dos graus/direções e dos 9 componentes são importadas de `textos.ts`
  (sem duplicar). "De onde vêm os dados" lê só o cache (`sessao.lerCache`, relido quando a situação
  muda; nunca exige rede): data da atualização, último concurso, e do cabeçalho da tabela_geral o
  perfil, a janela, a normalização, `feature_version` e o `hash_toml` abreviado (8 caracteres; completo
  no `title` e num `<details>`). Versão do app: constante `__VERSAO_APP__` injetada pelo Vite
  (`define`, vinda do package.json; declarada em `src/globais.d.ts`). Avisos centralizados em
  `textos.avisos` (não prevê / jogo responsável). `src/lib/textos-varredura.test.ts` falha se o
  módulo de textos tiver linguagem de previsão (lista e exceções documentadas no próprio teste).
- Histórico (6.1), aba Conferir (`#/conferir?loteria=quina`): `src/telas/Historico.svelte` +
  `LinhaConcurso.svelte` + `historico.ts` (tudo que é lógica fica em funções puras testadas: leitura da
  busca digitada, `consultarHistorico`, `janelaVirtual`, visão por estado). Lê `historico.json` do cache
  (`sessao.lerCache`, depois `sessao.garantir`); mesma precedência de loteria da Força (URL, `localStorage`,
  Lotofácil; a chave guardada é a mesma). Lista do concurso mais recente ao mais antigo. Busca por número
  ou por data (dd/mm/aaaa com máscara; também aceita AAAA-MM-DD; sem `Date`): mostra só o(s) concurso(s)
  encontrado(s); inexistente ou data sem sorteio dão mensagem (com o sorteio anterior e o seguinte mais
  próximos). Filtro por dezenas: o volante em modo seleção (`<details>`), concursos que contêm TODAS as
  dezenas, no máximo quantas saem por concurso; busca e filtro valem juntos. Dezena do filtro na linha:
  anel e negrito (não só cor) e frase para leitor de tela. Lista virtual própria, sem dependência: linhas de
  altura fixa em rem por loteria (`ALTURA_LINHA_REM`), a página rola (sem rolagem aninhada), só as linhas
  perto da tela existem no DOM (cerca de 13 a 15, 3 de folga de cada lado), `padding` do `<ul>` reserva o
  resto. O estado de `situacao` usa `$state.raw` (milhares de listas, sem proxy reativo).
- Aba Conferir (6.2): `src/telas/Conferir.svelte` alterna duas seções pelo hash
  (`#/conferir?loteria=quina` = Conferir jogo, o padrão; `...&secao=historico` = Histórico, helpers
  `hashDoJogo`/`hashDoHistorico` em `lib/rotas.ts`). Links antigos `#/conferir?loteria=X` sem `secao`
  agora abrem Conferir jogo; o Histórico exige `&secao=historico`. Conferir jogo: `ConferirJogo.svelte` + `conferir.ts`
  (puro). Volante em modo seleção, quantidade válida em `QUANTIDADE_JOGO` (Lotofácil 15-20, Mega-Sena
  6-20, Quina 5-15; o volante bloqueia novas dezenas no máximo). O resultado só aparece com quantidade
  válida e histórico carregado. `conferirJogo` faz uma passada com uma tabela de presença (`Uint8Array`),
  sem alocar por concurso: contagem por número de acertos, melhor resultado e todos os concursos em que
  ocorreu (mais recente primeiro); `concursosComAcertos` lista uma faixa; cada faixa da tela é um `<details>` (`FaixaAcertos.svelte`) que só
  calcula a lista (até 20 concursos, "e mais N") ao expandir. Faixas impossíveis (`minimoAcertos`) não aparecem.
  Testada com valores à mão e contra um cálculo ingênuo sobre as 3 fixtures reais. Contador em região viva
  (`role=status`); bolas são botões com `aria-pressed`; melhor faixa marcada com texto, não só cor. O
  botão "Salvar jogo" veio na 6.3 (abaixo). Estado comum das telas de dados (Força,
  Histórico, Conferir) em `telas/estado-tela.ts` (`SituacaoTela`, `EstadoTela`, `estadoEData`).
- Jogos salvos (6.3), `src/jogos/` + seção "Meus jogos" da aba Conferir (`#/conferir?loteria=quina&secao=jogos`,
  `hashDosJogos`). Modelo (`jogo.ts`, puro): `{ id, loteria, nome|null (até 40 caracteres), dezenas ordenadas e
válidas por `QUANTIDADE_JOGO`, criadoEm }`; `validarJogoSalvo` é a única porta de entrada (salvar, importar e
  leitura do banco; registro ruim no banco é pulado, nunca apagado). Persistência em IndexedDB num banco PRÓPRIO
  (`forca-loterias-jogos`, loja `jogos`, índice por loteria), separado do cache do contrato
  (`forca-loterias`): atualizar ou limpar o cache de dados não toca nos jogos (teste em `testes/jogos.test.ts`).
  "Apagar todos os jogos desta loteria" (pedido de 2026-12-01): `apagarDaLoteria(loteria)` apaga só os jogos
  válidos da loteria da tela, numa transação (`delete` em fatias); a confirmação em `FolhaModal` mostra a
  contagem, oferece "Exportar antes" (o arquivo traz TODAS as loterias) e NÃO há desfazer no lote (a proteção é
  a confirmação e o arquivo exportado; o desfazer de um jogo individual continua).
  `RepositorioResiliente` segue o padrão do armazenamento de dados (cai para memória com `aviso`, e a tela avisa
  que o jogo vale só até fechar o app). `servico.ts`: `salvarJogo` (não duplica: mesma loteria + dezenas),
  `exportarJogos`, `importarJogos`, `pedirArmazenamentoPersistente` (`navigator.storage.persist()`, best-effort,
  chamado ao salvar o primeiro jogo; nunca bloqueia). Backup = arquivo JSON do app
  `{ formato: "forca-loterias-jogos", versao: 1, exportadoEm, jogos: [...] }` (não é o contrato de dados);
  campos desconhecidos são ignorados, versão maior ou envelope errado é recusado sem alterar nada, e importar
  valida item a item e relata entraram / ignorados (já salvos) / inválidos; id repetido com outro conteúdo ganha
  id novo. Exportar baixa por Blob + `a[download]` (`lib/download.ts`); importar usa `input[type=file]` acionado
  por botão. Tela: `SalvarJogo.svelte` (nome opcional + "Salvar jogo", só habilitado com quantidade válida),
  `MeusJogos.svelte` (lista por loteria, Conferir carrega o jogo no volante, renomear inline, apagar com
  `FolhaModal` e "Desfazer", melhor resultado histórico só se o histórico estiver em cache, mensagens em
  região viva). Decisão: o backup é o arquivo exportado; sem nuvem; limpar os dados do navegador apaga os jogos
  (dito na tela). A conferência automática veio na 6.4 (abaixo).
  Falhas: `RepositorioResiliente` só cai para memória se o IndexedDB não existe ou NÃO ABRE (`ErroAbertura`, com
  aviso). Se abre e uma operação falha depois, ela é repetida uma vez com a conexão refeita; persistindo, o erro
  chega à tela (leitura: aviso "não foi possível ler" + "Tentar ler de novo", sem lista vazia e com Exportar
  bloqueado; gravação: mensagem de falha). Teto de jogos POR LOTERIA (decisão do usuário, 2026-12-01):
  Lotofácil 10.000 e Mega-Sena, Quina e Lotomania 1.000 cada (`MAXIMO_JOGOS_POR_LOTERIA` em
  `src/jogos/limites.ts`, constante única; um jogo de uma loteria não ocupa o teto de outra). Valem para salvar um
  jogo (`cheio`), salvar um lote e importar. Importação: o arquivo aceita a soma dos tetos (13.000 itens,
  `MAXIMO_ITENS_ARQUIVO`; acima, o arquivo é recusado inteiro) e até 16 MB (`TAMANHO_MAXIMO_ARQUIVO`; um backup
  cheio mede cerca de 5,1 MB), e cada loteria respeita o seu teto: os primeiros itens do arquivo entram até
  encher, o resto fica de fora, a tela diz quantos e de qual loteria (`foraDoTeto`) e nada existente é apagado.
  Ids já guardados (`listarIds`, inclusive registros inválidos) nunca são sobrescritos;
  `criadoEm` é normalizado para UTC.
  Volume (até 10.000 jogos da Lotofácil): a lista de Meus jogos é paginada (25 por página, navegação Primeira,
  Anterior, Próxima, Última e "Ir para a página"; o "melhor resultado" só é calculado para a página aberta);
  validar registros do banco, planejar e criar lotes, planejar a importação, conferir o conjunto e exportar
  rodam em fatias de até 40 ms (`src/lib/cooperativo.ts`, `criarCedente`), e a gravação usa UMA transação com os
  `put` em fatias. Medido no Chrome headless a 360 px com 10.000 jogos da Lotofácil e 3.000 das outras
  (CPU 1x e 4x via CDP): nenhuma tarefa passou de 120 ms a 4x; salvar o lote de 10.000 leva 1,0 s (1x) e
  2,2 s (4x) em fatias; importar 13.000 jogos 1,0 s e 2,1 s; abrir Meus jogos 0,2 s e 0,6 s; trocar de página
  0,02 a 0,13 s. Conferir 10.000 jogos contra 3.842 concursos (Fechamento) leva cerca de 2,3 s (1x), com barra
  de progresso. Apagar todos os jogos de uma loteria (10.000 da Lotofácil, Chrome 360 px, CPU 1x): 2,0 s de
  relógio, maior tarefa 123 ms (o commit do IndexedDB corre fora do fio). Como medir de novo: `npm run build`, `npm run preview` numa porta livre, Chrome com
  `--remote-debugging-port` e o protocolo CDP (`Emulation.setCPUThrottlingRate`, `Fetch` para servir
  `publico/v1` no lugar da URL base, `PerformanceObserver` de `longtask`).

- Conferência automática (6.4), `src/jogos/conferencia-automatica.ts` (puro), `novidades.ts` (liga ao repositório
  e ao cache, sem rede) e `servico.marcarComoVisto`. Cada jogo guarda `conferidoAte` (último concurso cujo
  resultado a pessoa já viu): campo OPCIONAL, `null` = sem marca. Compatibilidade: arquivos de backup antigos
  sem o campo seguem válidos (importam como `null`), exportar grava o campo e importar o preserva (valor
  inválido vira `null` sem recusar o jogo); a `versao` do arquivo continua 1, pois apps antigos só ignoram o
  campo. Jogo novo nasce com `conferidoAte` = último concurso do histórico mostrado (o passado não vira
  novidade); jogo sem marca recebe o último concurso conhecido na primeira conferência. Regra:
  `concursosPosteriores` junta o histórico em cache e o `ultimo.json` (um único concurso novo é conferido só
  com o `ultimo.json`, sem baixar o histórico); se o histórico em cache está atrás e há buraco, o jogo fica
  `pendente` (nunca "0 acertos" por falta de dado). `conferirConcursosNovos` devolve acertos por concurso,
  melhor (empate: o mais recente) e `naFaixaPremio` (`FAIXA_PREMIO`: Lotofácil 11, Mega-Sena 4, Quina 2;
  rótulo "acertos", o app não calcula valor de prêmio e diz isso na tela). Quando roda: `sessao.svelte.ts` chama
  `calcularNovidades` ao fim da abertura/atualização (ultimo.json já sincronizado), depois que o segundo plano
  baixa o histórico e ao voltar à aba Início; a abertura enxuta NÃO baixa o histórico só para isso. Em Meus
  jogos, se há jogos e o histórico falta ou está atrás do último concurso, `garantir` baixa sob demanda.
  Início: cartão "Concurso N saiu: seus jogos salvos da Quina" com resumo ("2 jogos conferidos; melhor: 3
  acertos"), jogos na faixa e link para Meus jogos (nada se há 0 jogos ou nada novo). Meus jogos: jogo com
  concurso novo ganha borda grossa + selo em texto "Novo: concurso N", acertos por concurso (até 5, "e mais N")
  e "Marcar como visto" (só avança `conferidoAte`; nunca é marcado sozinho). Offline usa o último cache; sem
  notificação push (backlog). Testes: puros com valores à mão, `testes/conferencia-automatica.test.ts`
  (servidor falso + concurso 7142 sintético via `ServidorFalso.publicarConcursoQuina`, IndexedDB falso,
  recarregar, offline, ultimo.json adulterado) e de componente (`Inicio.novidade.test.ts`,
  `MeusJogos.novidade.test.ts`). Capturas 360/1280 px, claro e escuro, conferidas (2026-10-15).
- Estatísticas, funções puras (7.1), `src/estatisticas/estatisticas.ts`: `calcularEstatisticas(slug,
concursos, janela)` com janelas 10/50/100/`'total'` (últimos N; com menos concursos usa todos e informa
  `tamanho`), numa só passada: frequência por dezena (+ esperado N·k/total), atraso atual (`null` = não saiu
  na janela, listado em `semAparicao`; `rankingAtraso` só tem atraso conhecido), pares/ímpares (distribuição,
  média, esperado), soma (média, mín., máx., esperado) e repetidas do anterior (só concursos com o anterior
  na janela: `comparacoes = tamanho - 1`). Descrevem o passado, não preveem o sorteio. Verificação:
  `testes/fixtures/estatisticas-esperado.json` é gerado por SQL direto nos bancos `resultados_*.db` com
  `py -3.12 app/testes/gerar-esperado-estatisticas.py` (a partir da raiz; confere antes que o
  `historico.json` da fixture é idêntico ao banco até o último concurso da fixture). Regerar quando as
  fixtures forem renovadas.
- Tela Estatísticas (7.2), aba `#/estatisticas?loteria=quina&janela=50` (`janela` = 10, 50, 100 ou `total`;
  padrão 50; precedência da loteria: URL, aparelho, Lotofácil; troca por `replaceState`). `telas/Estatisticas.svelte`
  usa `calcularEstatisticas` (7.1) sem recalcular nada, só quando muda a loteria, a janela ou a lista (mudar o
  estado da sincronização não refaz a conta); histórico sob demanda pela sessão como Histórico/Conferir jogo.
  Gráficos em SVG próprio, SEM biblioteca (decisão de 2026-10-15): `estatisticas/grafico.ts` (puro) monta barras,
  escala (começa em zero, passos 1/2/5, inteira), ticks e extremos; `telas/GraficoFrequencia.svelte` só desenha.
  O viewBox tem a largura medida da caixa (ResizeObserver; 320 sem medição), então texto e barras ficam em px
  reais: Quina com 80 barras em 360 px, eixo 01, 10 ... 80 (Lotofácil de 5 em 5). Acessibilidade: `role="img"`
  com rótulo curto (descrição + maior/menor, sem ler as dezenas todas), `<details>` "Ver como tabela" (dezena,
  vezes, esperado, diferença com sinal, região rolável focável), linha do esperado tracejada com contorno e
  legenda em texto, extremos com losango (maior) e círculo vazado (menor) mais frase na legenda (até 3
  empatados; acima disso nenhum marcador e a frase diz "N dezenas empatadas"), chips como radiogroup,
  região viva curta ("Mostrando Quina, últimos 50 concursos."). Honestidade: só texto qualitativo de que a
  diferença para o esperado é normal (sem desvio-padrão; a comparação formal é a 7.3); "Há mais tempo sem
  sair" mostra SEMPRE junto as dezenas que não saíram na janela e diz que cada sorteio é independente.
  Testes: `estatisticas/grafico.test.ts`, `telas/visao-estatisticas.test.ts`, `telas/Estatisticas.test.ts`
  (contagens conferidas contra leitura independente das fixtures). Capturas 360/1280 px, claro e escuro, das 3
  loterias e da Quina janela 10 conferidas (2026-10-15).
- Comparação com o acaso (7.3), `src/estatisticas/acaso.ts` (puro) + camada dentro da aba Estatísticas. Frequência
  de uma dezena em N concursos = binomial(N, K/total), com pmf exata (log-fatorial por Stirling, sem soma
  acumulada) e faixa central por quantis acumulados (menor x com CDF >= 2,5% e menor x com CDF >= 97,5%; a
  cobertura real é sempre >= 95% e é ela que define quantas dezenas se esperam fora da faixa, total x (1 -
  cobertura real), exato por linearidade). Pares por sorteio e repetidas do anterior = hipergeométrica exata em
  BigInt, a mesma de `avaliacao::Hipergeometrica` (src/avaliacao/topk.rs); repetidas = `da_loteria(cfg, K)`.
  A faixa usa o tamanho EFETIVO da janela. UI: faixa hachurada com bordas pontilhadas atrás das barras, traço grosso
  no topo das barras fora da faixa, legenda em texto, coluna "Dentro da faixa?" na tabela, texto-resumo ("N
  dezenas ficaram fora da faixa; ao acaso se esperam cerca de M ...") e, em Pares e Repetidas, mini-barras
  emparelhadas observado (cheia) x esperado (vazada com hachura) com percentuais escritos e tabela em `<details>`
  (valores com < 0,05% ao acaso e nenhuma ocorrência só aparecem na tabela). Janela 10 mostra a faixa larga e avisa.
  Conferência: `py -3.12 app/testes/gerar-esperado-acaso.py` (raiz do repositório) gera
  `testes/fixtures/acaso-esperado.json`: a hipergeométrica é calculada em Python exato E pelo back-end Rust de
  verdade (programa temporário que depende do crate por caminho, `--offline`, sem mexer no repositório) e o script
  exige igualdade inteiro a inteiro; a binomial (que o back-end não tem) é Python exato em inteiros. Testes:
  `estatisticas/acaso.test.ts` (tolerância 1e-9, 3 loterias, vários N), `grafico-comparacao.test.ts`,
  `telas/resumo-acaso.test.ts`, `telas/Estatisticas.acaso.test.ts`. Capturas 360/1280 px, claro e escuro,
  3 loterias e Quina janela 10 conferidas (2026-10-15).
  Revisão 7.3: legenda da faixa diz que 95% é a chance de CADA dezena; o resumo de dezenas fora da faixa é
  neutro (só o esperado ao acaso, sem julgar "normal", pois as dezenas de um sorteio não são independentes);
  aviso antes das listas; Soma das dezenas ganhou régua com faixa de 95% pela distribuição EXATA da soma
  (DP em BigInt, `contarSomas`) e tabela alternativa; Atraso mostra P(atraso >= a) = ((total-K)/total)^a e o
  número esperado de dezenas. Referências exatas em `gerar-esperado-acaso.py` (seções soma e atraso; a soma da
  Lotofácil é conferida por força bruta nos 3.268.760 jogos). Limite do quantil em ponto flutuante: ver `faixaCentral`.
- Seção "Por evidência" (7.4), aba Estatísticas: seletor "Frequência e atraso" (padrão; URLs antigas sem `secao`
  continuam valendo) e "Por evidência" (`#/estatisticas?loteria=quina&secao=evidencia`, com `&dezena=20` quando o
  detalhe está aberto). `telas/Estatisticas.svelte` virou só o título e o seletor (como Conferir); o conteúdo
  anterior está em `EstatisticasFrequencia.svelte` e a nova seção em `EstatisticasEvidencia.svelte`. Dados de
  `tabela_geral.json` pela sessão (lerCache + garantir), mesmos estados da Força. `telas/evidencia.ts` (puro):
  `agruparPorEvidencia` junta as dezenas por grau x direção PRONTOS do motor (sem recalcular), grupos do grau mais
  forte ao mais fraco, "viés" antes de "acaso", "Sem evidência calculada" (grau OU direção nulos) por último, só
  grupos com dezenas, ordem de posição dentro do grupo. A janela do seletor não se aplica: a tela mostra o
  perfil/janela do motor. Cada grupo é um cartão (região com h3, lista semântica); cada dezena é um botão com
  posição e variação (▲/▼/■ com sinal, igual à Força; texto por extenso no aria-label) que abre o mesmo
  `DetalheDezena` da Força. Resumo no topo com contagem por grupo e texto honesto (agrupar não prevê; nenhum grupo
  tem mais chance). Valor enumerado desconhecido faz a validação recusar o arquivo (nada de grupo inventado).
  Testes: `telas/visao-evidencia.test.ts`, `telas/Estatisticas.evidencia.test.ts` (3 loterias contra leitura
  independente do JSON cru), `lib/rotas.test.ts`, `lib/textos-varredura.test.ts`. Capturas 360/1280 px, claro e
  escuro, das 3 loterias conferidas (2026-10-15), sem rolagem horizontal. Revisão: o texto explicativo segue o
  contrato (o grau mede o quanto os dados convencem da hipótese favorecida, não o tamanho do desvio); cada cartão
  mostra `fraseEvidencia(grau, direcao)` abaixo do h3 (texto próprio para "Sem evidência calculada") e o topo diz
  que a ordem dos grupos segue o grau, não a chance de sair; `&janela=` é carregada (e ignorada) na URL da seção.
  Dívida: carregamento/estado/detalhe de dezena duplicam `Forca.svelte`; extrair um núcleo comum depois.
- 7.7 Seção "Taxa histórica" da Estatísticas (`telas/EstatisticasRankingTaxa.svelte`, `telas/ranking-taxa.ts`,
  `#/estatisticas?loteria=quina&secao=ranking`): o `ranking_taxa.json` como veio (Posição A, Nota A, diferença
  para o acaso, posição no índice, Posição B e Nota B rotulada "experimental"), ordenado pela Posição A, notas
  com 4 casas; sem grau de evidência nem faixa de componente. A chave `ranking_taxa` de `arquivos` é opcional
  (`validacao.ts`; sem ela a seção explica que não foi publicado) e o arquivo só é baixado ao abrir a seção, com o
  mesmo sha256/bytes/cache dos demais. No celular cada dezena é um bloco (papéis ARIA de tabela), sem rolagem
  horizontal; a partir de 40rem vira tabela de 7 colunas. Testes: `testes/ranking-taxa.test.ts`,
  `telas/Estatisticas.ranking.test.ts`, `lib/rotas.test.ts`, `lib/textos-varredura.test.ts`.
- 7.8 G-1 na Força (`telas/forca.ts`, `componentes/LinhaRanking.svelte`, `telas/Forca.svelte`): com a chave opcional
  `ranking_posicoes` no índice, a Lista ganha o selo "G-1 N" e a chave "Ordenar por: Força | G-1" (preferência em
  `forca.ordem` e `&ordem=g1`); o detalhe da dezena mostra o G-1 e a variação da dezena. Baixado junto da Força, com
  o mesmo sha256/bytes/cache. Sem o arquivo (ou de outro concurso que a tabela) a tela fica como antes, sem erro.
  Testes: `testes/ranking-posicoes.test.ts`, `telas/visao-g1.test.ts`, `telas/Forca.g1.test.ts`.
- Aba Fechamento (Fase 9), rota `#/fechamento?loteria=lotofacil` (só Lotofácil; as outras loterias mostram aviso
  e o botão "Usar a Lotofácil"). Módulos em `src/fechamento/`: `tipos.ts`, `combinacoes.ts`, `gerador.ts` (guloso
  determinístico com restrições: fixas, grupo junto, grupo limitado e faixas), `verificador.ts` (confere a cobertura
  por enumeração de todas as C(N,15) combinações do universo, independente do gerador), `faixa.ts` (regra Moldura e
  miolo), `execucao.ts` + `fechamento.worker.ts` + `protocolo.ts` (execução em Web Worker), `saida.ts` (.txt).
  Telas em `src/telas/`: `Fechamento.svelte` (formulário e resultado), `SeletorDezenas.svelte`, `SugestaoForca.svelte`
  (sugestão pela `tabela_geral`, mantém as fixas), `SaidaFechamento.svelte` (salvar, exportar, conferir) e
  `regra-moldura.ts`; escolhas do formulário ficam em memória (`estado-fechamento.ts`). O resultado traz só a
  cobertura VERIFICADA (pode ser menor que a pedida) e o app nunca afirma que o conjunto é o menor possível;
  o termo é sempre "cobertura" (a varredura de linguagem proíbe outras palavras). Execução: roda num Web Worker
  (a tela não trava), com cancelamento, teto de 30 s e teto de 5.000 jogos (`TETO_TEMPO_MS`, `TETO_JOGOS`);
  estourar um teto mostra aviso e nenhum resultado parcial; sem Worker roda na thread da tela (o teto de tempo
  vale, o cancelamento é limitado). Salvar em Meus jogos: teto de 10.000 jogos da Lotofácil
  (`MAXIMO_JOGOS_POR_LOTERIA`; as outras loterias têm 1.000 cada e não contam aqui); a tela diz quanto cabe antes de gravar e nada é gravado se o lote não cabe, a menos que
  a pessoa escolha salvar só os primeiros. Regra Moldura e miolo: a moldura é a borda do volante 5x5 (16 dezenas) e
  o miolo o centro 3x3 (9); só entram jogos com 9 a 10 da moldura e 5 a 6 do miolo; o percentual histórico mostrado
  descreve o passado (conferido com `conferirJogo` sobre o histórico em cache) e a regra pode reduzir a cobertura.
  Explicação para o usuário na Entenda (`textos.entenda.fechamento`).
- Download sob demanda (`src/dados/sob-demanda.ts`): a abertura baixa só `index.json` +
  `ultimo.json` das 3 loterias. `tabela_geral` e `historico` vêm (1) quando a tela abre, por
  `sessao.garantir({ arquivos, loterias })` (devolve o cache se estiver sem rede), e (2) em
  segundo plano, quando a Início está atualizada: um tipo de arquivo por vez, em
  `requestIdleCallback`, em silêncio, e nunca com Save-Data ligado. Assim o app inteiro funciona
  sem rede mesmo que o usuário só tenha aberto a Início.
- `testes/`: fixtures (cópias de `publico/v1/`) e testes de dados.

## Testar no celular e problemas conhecidos

- Celular na rede local (`npm run dev -- --host` ou `npm run preview -- --host`): o endereço é
  `http://<ip-do-PC>:porta`, que NÃO é contexto seguro, e `crypto.subtle` (usado na conferência de SHA-256 dos
  dados) só existe em contexto seguro; sem ele a atualização dos dados falha. Duas saídas: (1) no Chrome do
  Android abrir `chrome://flags/#unsafely-treat-insecure-origin-as-secure`, ativar, informar a origem exata
  (`http://<ip-do-PC>:porta`) e reiniciar o Chrome; ou (2) servir por HTTPS (ex.: GitHub Pages, ver abaixo).
  Service worker e instalação como app também exigem HTTPS.
- Testes: se o Vitest falhar com `failed to find the runner`, entre na pasta pelo caminho da raiz do
  repositório (ex.: `cd /c/Users/<usuario>/Documents/Bots/spider/rust_spider && cd app`) e rode de novo; o
  caminho pelo atalho/outro alias da pasta confunde o Vitest no Windows.

## Publicação (GitHub Pages)

Decisão (2026-10-15): GitHub Pages, deploy por GitHub Actions a partir da `main` do repositório público
`edxgar48/rust_bot`. URL esperada: **https://edxgar48.github.io/rust_bot/** (site de projeto, num subcaminho).

**Preparado, mas NÃO verificado em produção:** o workflow existe e o build foi conferido servido em
`/rust_bot/` num servidor local (abaixo). Não foram verificados: o deploy real, o HTTPS do Pages, nem a
instalação nos aparelhos. O que o usuário precisa fazer:

1. Fazer o push da `main` com `.github/workflows/app-pages.yml` e `app/`.
2. No GitHub: Settings, Pages, "Build and deployment", Source: **GitHub Actions** (uma vez só; sem isso o
   job `deploy` falha). O repositório precisa estar público (ou ter plano que permita Pages privado).
3. Acompanhar a aba Actions; ao fim, o job `deploy` mostra a URL.

### Como o deploy dispara

`.github/workflows/app-pages.yml` roda em push na `main` que mude `app/**` ou o próprio workflow, e
manualmente (Actions, "App no GitHub Pages", Run workflow). Job `qualidade`: `npm ci`, `lint`, `check`,
`test`, `build` (Node 22) e envia `app/dist` como artefato; só se tudo passar roda o job `deploy`
(`actions/deploy-pages`). Permissões mínimas (`contents: read`; `pages: write` e `id-token: write` só no
deploy); `concurrency: pages` sem cancelar deploy em andamento. Não usa Rust nem `publico/`: nenhum teste do
app lê arquivos ignorados pelo git (as fixtures de `testes/fixtures/` são versionadas e marcadas `-text`
em `.gitattributes`; os `.py` de verificação e geração de fixtures NÃO rodam no CI).

### Subcaminho, rotas e 404

O build usa `base: './'` e o manifesto usa `start_url`/`scope` `./`, então o mesmo `dist/` serve na raiz e
em `/rust_bot/`. As rotas são por hash (`#/forca`), que nunca vão ao servidor: recarregar qualquer tela
cai sempre em `index.html`. Por isso NÃO há `404.html`: um caminho inexistente (`/rust_bot/xyz`) mostra o 404
padrão do Pages, o que é aceitável (o app não gera links assim). Verificação local (Chrome real, Python 3.12):

```bash
npm run build
MSYS_NO_PATHCONV=1 py -3.12 scripts/verificar-pwa.py --prefixo /rust_bot/   # no Git Bash do Windows
```

`--prefixo` serve `dist/` só dentro do subcaminho (a raiz devolve 404, como no Pages) e confere: escopo do
service worker = `.../rust_bot/`, manifesto e todos os ícones resolvem, instalabilidade sem erro, recarregar em
`#/forca?loteria=quina`, `#/estatisticas` e `#/entenda`, precache e abertura offline após a primeira visita.
Resultado em 2026-10-15: 0 falhas. Isto roda em `http://localhost`, não em HTTPS real.

### Dados: URL base, CORS e atraso

Os dados NÃO ficam no Pages: vêm de `URL_BASE_PADRAO` em `src/dados/config.ts`
(`https://raw.githubusercontent.com/edxgar48/rust_spider_dados/main/v1/`). Medido com
`curl -I .../v1/index.json` (2026-10-15): `access-control-allow-origin: *` (o app, em outra origem, consegue
ler) e `cache-control: max-age=300`. Efeito: depois de `sync publicar`, o `raw.githubusercontent.com` pode
continuar servindo a versão anterior por até cerca de 5 minutos. O cliente já se protege: baixa com
`cache: 'no-store'` (ignora o cache do navegador, mas não o da borda do GitHub), e como cada arquivo é
cacheado separadamente, pode ver um `index.json` novo ao lado de um arquivo velho; nesse caso o `sha256`/`bytes`
não bate, o arquivo é recusado e o cache válido anterior continua valendo, e a próxima sincronização (poucos
minutos depois) resolve. Não há cache-busting por URL (o contrato não prevê). Para o usuário isso aparece como
dado "desatualizado" por alguns minutos, nunca como dado errado.

Trocar de fonte dos dados (outro repositório, R2, S3): editar só `URL_BASE_PADRAO` em `src/dados/config.ts`
(a barra final é garantida por `normalizarUrlBase`) e publicar o app de novo. Não há variável de ambiente de
build: é de propósito, para a URL ficar num só lugar (`scripts/verificar-pwa.py` também lê dali). O novo host
precisa responder com `Access-Control-Allow-Origin`.

### Reverter

Actions, abrir a execução anterior que estava boa, "Re-run all jobs": refaz o build daquele commit e
publica de novo. Alternativa: `git revert` do commit ruim e push. O service worker do aparelho pega a versão
revertida na próxima abertura (a nova versão fica esperando e vale na abertura seguinte); jogos salvos e cache
de dados ficam no IndexedDB e não são tocados pelo deploy.

### Checklist no celular (a fazer pelo usuário; HTTPS real, nada disto foi testado em aparelho)

- Abrir a URL no celular: a Início mostra o último concurso das 3 loterias; abas Força, Conferir, Estatísticas
  e Fechamento abrem, e o botão "?" do topo abre a Entenda; recarregar numa aba continua nela.
- Android (Chrome): menu, "Instalar app" (ou o botão "Instalar app" na Início). Ícone com o desenho inteiro
  (versão maskable), abre em tela cheia sem barra do navegador, splash com fundo claro.
- iOS (Safari): Compartilhar, "Adicionar à Tela de Início". Ícone correto; a tela de abertura pode ficar
  branca (não há `apple-touch-startup-image`).
- Modo avião depois da primeira visita (e de a Início ter ficado "atualizada"): o app abre com os dados do
  cache e diz que está sem rede.
- Salvar um jogo, fechar o app, reabrir: o jogo continua lá. Exportar o backup funciona.
- Tema claro e escuro; sem rolagem horizontal em 360 px.
- Depois de um `sync publicar`, esperar até cerca de 5 minutos e conferir que a Início mostra o concurso novo.
