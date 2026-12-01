# Planejamento — front-end (app PWA) (Fases 4 a 8)

Continuação de `docs/PLANEJAMENTO.md` (back-end, Fases 0 a 3, concluídas). O
ponto de contato entre os dois é o contrato de dados `docs/contrato-v1.md`.
Mudança de escopo ou de definição entra aqui primeiro, nunca só no código.

## Decisões (2026-10-14)

- **PWA**: uma base de código roda no navegador (desktop e celular) e se
  instala na tela inicial do Android e do iOS, sem loja. Funciona offline.
- **Pilha**: TypeScript + Svelte 5 com Vite (revisável na 4.1 se o protótipo
  mostrar problema), PWA por service worker (`vite-plugin-pwa`), testes com
  Vitest (lógica) e Playwright (ponta a ponta), gráficos em SVG próprio ou
  biblioteca leve (decidir na 7.1).
- **Local**: pasta `app/` neste repositório; um único repositório para
  contrato e app evoluírem juntos. `app/` tem `package.json` próprio e fica
  fora do `cargo build`.
- **Sem servidor**: o app só lê os JSON estáticos do contrato `v1`. Nada de
  API, conta, login ou banco no servidor. Dados do usuário (jogos salvos,
  preferências) ficam no aparelho (IndexedDB/localStorage).
- **Hospedagem: GitHub Pages** (decidido em 2026-10-15). O build é estático e
  funciona em qualquer hospedagem de arquivos; o deploy é por GitHub Actions
  a partir da `main`, em subcaminho (`/rust_bot/`), por isso caminhos relativos.
- **Escopo do MVP**: (1) último resultado das 3 loterias; (2) tabela de força
  por dezena; (3) histórico e conferência de jogo; (4) estatísticas e
  explicações. Fica fora do MVP: notificações push, premiação/rateio,
  outras loterias, contas, modelos de ML no app.
- **O app não calcula o motor.** Índice, posição, componentes e evidência vêm
  prontos de `tabela_geral.json`. Estatísticas simples sobre o histórico
  (frequência, atraso, pares/ímpares, soma) são calculadas no aparelho a
  partir de `historico.json`, em funções puras testadas; se alguma exigir a
  lógica do motor, vira pedido de campo novo no contrato (Fase 2), nunca
  reimplementação paralela.

## Princípios

- **Honestidade estatística.** Sorteios são independentes; o índice de força
  não prevê resultado. Toda tela que mostra ranking, índice ou evidência
  deixa isso claro, sem linguagem de "palpite certo", "dezena quente que vai
  sair" ou promessa de ganho. O texto vem do que o back-end já avalia (Fases
  1c, 1d, 1e). Toda tela de jogo mostra um aviso curto de jogo responsável.
- **Contrato é a fronteira.** O app segue `docs/contrato-v1.md` à risca:
  confere `schema_version` = 1, usa o `index.json` e o `sha256` (contrato,
  "Como o app deve usar o `index.json`"), ignora campos desconhecidos, trata
  ausência como `null`, nunca confia em ordem de chave. URL base numa
  configuração única.
- **Offline primeiro.** Última versão válida dos dados fica em cache; sem
  rede o app abre e diz de quando são os dados. Um arquivo que falha na
  conferência do hash não troca os dados locais.
- **Mobile primeiro, funciona em desktop.** Toque de 44 px, uso com uma mão,
  sem rolagem horizontal da página; tema claro e escuro; acessível (contraste,
  foco, leitor de tela; cor nunca é a única informação).
- **Português**: código, nomes e textos da interface, seguindo o estilo do
  projeto. Textos de tela em um só módulo (facilita revisão e futura
  tradução).
- **Sem segredo e sem rastreio**: sem analytics de terceiros no MVP; nada
  sai do aparelho.

## Telas do MVP

| Tela | Conteúdo | Dados |
|---|---|---|
| Início | Cartão por loteria: último concurso, data, dezenas sorteadas; "dados de <data>" e estado de atualização | `index.json`, `ultimo.json` |
| Tabela de força | Ranking das dezenas do próximo concurso: posição, variação (subiu/caiu), índice, grau de evidência; alternar lista e volante colorido; detalhe da dezena com os 9 componentes | `tabela_geral.json` |
| Histórico | Lista paginada/virtualizada de concursos, busca por número e data, filtro por dezena | `historico.json` |
| Conferir jogo | Usuário marca dezenas (volante da loteria), vê acertos em cada concurso e o melhor resultado histórico; salva jogos no aparelho | `historico.json` |
| Estatísticas | Frequência, atrasos, pares/ímpares, soma, repetição do concurso anterior, por loteria e janela | `historico.json` |
| Entenda (fora da barra desde 2026-11-27: abre pelo botão "?" do cabeçalho, `#/entenda`) | O que é o índice, o que a evidência significa, por que não prevê sorteio, de onde vêm os dados, versão do contrato e do perfil (`perfil`, `hash_toml`) | `tabela_geral.json` (cabeçalho) |
| Ajustes | Loteria padrão, tema, limpar dados locais, versão do app | local |

## Fases

### Fase 4 — Fundação do app

| # | Tarefa | Pronto quando |
|---|---|---|
| 4.1 | Esqueleto em `app/`: Vite + Svelte + TypeScript estrito, lint, formatação, Vitest, `npm run build` gerando estático; `app/README.md` e comandos no `CLAUDE.md` | build, lint e testes rodam do zero em máquina limpa |
| 4.2 | Camada de dados (`app/src/dados/`): cliente do contrato com URL base configurável, validação de `schema_version`, conferência de SHA-256 e `bytes`, tipos TypeScript dos 4 arquivos, tolerância a `null` e campo novo | testes com os JSON reais de `publico/v1/` copiados para `app/testes/fixtures/` e com arquivos adulterados (hash errado, `schema_version` 2, loteria `null` no índice) |
| 4.3 | Cache e offline: guardar a última versão válida por arquivo (IndexedDB), atualizar só o que mudou no `sha256`, service worker para o app shell | app abre em modo avião com dados da última sincronização; hash inválido não troca os dados locais |
| 4.4 | Sistema de design: tokens de cor/tipografia/espaçamento, tema claro/escuro, componentes base (cartão, bola de dezena, volante, lista, aviso), navegação por abas | catálogo de componentes verificado em 360 px e 1280 px |
| 4.5 | Decisão de estilo visual validada com mockups das telas principais (skill `app-mockup`) antes de construir as telas | usuário aprova os mockups |

### Fase 5 — Telas de resultado e ranking

| # | Tarefa | Pronto quando |
|---|---|---|
| 5.1 | Início: cartões das 3 loterias com último concurso, estado de atualização e erro de rede | mostra dados reais; sem rede mostra o cache com a data |
| 5.2 | Tabela de força: lista ordenada, variação de posição, grau e direção de evidência com rótulos de exibição (mapeamento dos identificadores do contrato, com teste que cobre todos os valores) | confere com `sync tabela` para as 3 loterias |
| 5.3 | Volante colorido e detalhe da dezena (9 componentes, `null` mostrado como "sem dados na janela", nunca zero) | `null` e valores extremos tratados |
| 5.4 | Tela "Entenda" e avisos: textos revisados por quem entende o motor (reaproveitar a leitura de `docs/GUIA.md`) | revisão de linguagem aprovada; nenhum texto sugere previsão |

### Fase 6 — Histórico e conferência de jogo

| # | Tarefa | Pronto quando |
|---|---|---|
| 6.1 | Histórico: lista virtualizada, busca por concurso/data, filtro por dezena | fluida com o maior histórico (cerca de 340 KB) em celular modesto |
| 6.2 | Conferir jogo: seleção no volante com a quantidade válida da loteria (Lotofácil 15–20, Mega-Sena 6–20, Quina 5–15), acertos por concurso e melhor resultado histórico | função pura de conferência testada com valores à mão |
| 6.3 | Jogos salvos no aparelho (IndexedDB): criar, nomear, apagar (um, com desfazer; ou todos de uma loteria, com confirmação e sem desfazer), exportar e importar como arquivo. Teto de jogos **por loteria** (decisão do usuário 2026-12-01): Lotofácil 10.000, Mega-Sena, Quina e Lotomania 1.000 cada | sobrevive a recarregar a página e a atualizar dados; o teto de uma loteria não depende dos jogos das outras; Exportar nunca gera arquivo que Importar recusa |
| 6.4 | Conferência automática: ao chegar concurso novo, o app mostra o resultado dos jogos salvos | testado com concurso simulado |

### Fase 7 — Estatísticas

| # | Tarefa | Pronto quando |
|---|---|---|
| 7.1 | Funções puras de estatística sobre o histórico (frequência, atraso atual, pares/ímpares, soma, repetidas do anterior, janelas 10/50/100/total) e escolha da biblioteca de gráficos | resultados idênticos a cálculo independente (ex.: SQL sobre os bancos) nas 3 loterias |
| 7.2 | Telas de estatísticas com gráficos acessíveis (cor não é a única informação; tabela alternativa) | revisão de acessibilidade ok |
| 7.3 | Comparação com o esperado ao acaso (hipergeométrica/binomial) junto de cada estatística, para o usuário ver que o desvio é normal | números conferem com os da avaliação do back-end |
| 7.4 | Seção "Por evidência" na aba Estatísticas (pedido do usuário, 2026-10-15): as dezenas da `tabela_geral.json` agrupadas por grau e direção de evidência, mantendo a ordem de posição dentro de cada grupo, para ver quais dezenas têm o mesmo grau juntas | dados idênticos à tabela do motor; textos sem sugerir que o agrupamento prevê o sorteio; acessível em 360 px |
| 7.5 | Botão "Inserir" por dezena na tabela da Força (pedido do usuário, 2026-10-16): entre a variação e o índice, leva a dezena para o volante de Conferir jogo já marcada, para completar e salvar. Rascunho só em memória de módulo (`telas/rascunho-jogo.ts`): sem duplicar, respeita o máximo da loteria (feedback em texto), outra loteria começa rascunho novo, tocar de novo remove; atalho "N dezenas no jogo · Abrir em Conferir" leva ao hash do jogo. O rascunho só é consumido após esse atalho, na montagem de Conferir jogo (volante vazio; jogo de Meus jogos tem precedência), sem nome | alvo de toque >= 44 px e `aria-label` por dezena; 360 px sem rolagem horizontal; textos só em `textos.ts` e sem linguagem proibida; testes do store, da Força e da integração com Conferir |
| 7.6 | Borda nas posições da Força sorteadas no concurso anterior (pedido do usuário, 2026-10-24): na vista Lista, o número da posição que uma dezena do último concurso ocupava ANTES do sorteio (`posição atual + variacao_posicao`) ganha borda âmbar (`--cor-sorteada`) só em volta dele, na 1ª coluna (não na linha inteira); marca a posição, não a dezena. Só o concurso anterior, sem seletor de períodos (descartado: o ranking vem de uma janela fixa do Rust). Calculado no app a partir de `tabela_geral.json` e `ultimo.json` (a Força passa a pedir os dois); o ranking e o índice não mudam e o contrato v1 também não. Sem `ultimo` do mesmo concurso ou sem variação, nada é marcado. Legenda no fim da tela, junto dos avisos | cor nunca é a única informação (texto falado `posição sorteada no concurso anterior` + legenda); textos só em `textos.ts`; teste da função `posicoesSorteadasNoAnterior` |
| 7.7 | Ranking por taxa histórica (pedido do usuário, 2026-10-27; depende da 1f e do `ranking_taxa.json`): nova aba da tela Estatísticas (decisão de 2026-10-27), com a tabela das N dezenas ordenada pela taxa da posição (nota A), mostrando só o que o `ranking_taxa.json` traz (contrato da 2.5): posição no índice, nota A, diferença para o acaso, posição no ranking por A e por B; nota B só como coluna rotulada "experimental". Sem grau de evidência e sem faixa de componente (o app não calcula tercis; o `evidencia_grau` da `tabela_geral.json` mede outra coisa e não entra). Arquivo ausente do `index.json` (chave opcional) → a aba explica que o ranking não foi publicado. Legenda e aviso de que descreve o passado e não prevê o sorteio | dados idênticos ao `ranking_taxa.json`; cor nunca é a única informação; textos só em `textos.ts` e sem linguagem proibida; 360 px sem rolagem horizontal |
| 7.8 | G-1 na tela da Força (pedido do usuário, 2026-10-31; depende da 1g e do `ranking_posicoes.json` da 2.6): na vista Lista, cada linha ganha um selo "G-1 5º" (o `g_1` da posição que a dezena ocupa, lido do `ranking_posicoes.json`), e uma chave "Ordenar por: Força | G-1" reordena a lista; ao ordenar por G-1, a primeira coluna passa a mostrar o G-1 e o selo mostra a posição de Força. Decisões do usuário (2026-10-31): a mesma lista, sem rolagem horizontal nem painéis; G-1 apresentado como **um dado extra, sem rótulo de "experimental"**, coberto pelo aviso geral que a tela já tem, que passa a citar o G-1 (descreve o passado, não prevê o sorteio). A vista Volante não muda, e a chave só aparece na Lista. `ranking_posicoes` é chave opcional do `index.json`: ausente → sem selo e sem chave, sem erro. Baixado junto da Força quando o `index.json` lista a chave. Preferência de ordenação guardada no aparelho e na URL (`&ordem=g1`), como a de exibição. Detalhe da dezena mostra o G-1 e a variação. A borda da 7.6 não muda. Textos só em `textos.ts`; a tela Entenda ganha um parágrafo curto sobre o G-1 | dados idênticos ao `ranking_posicoes.json`; cor nunca é a única informação (texto falado do selo e da ordenação); alvo de toque >= 44 px; 360 px sem rolagem horizontal; textos sem linguagem proibida; testes da junção por dezena, da ordenação e do arquivo ausente |
| 7.9 | PDF da tabela G-1 (pedido do usuário, 2026-11-05; depende da 7.8): na tela Força, com o `ranking_posicoes.json` do mesmo snapshot da tabela, o botão "Baixar PDF do G-1" gera no aparelho (sem dependência nova e sem rede) um PDF A4 para imprimir e comparar com o sorteio depois: dezenas em ordem de G-1 (G-1, dezena, posição de força, variação no G-1), cabeçalho com loteria, concurso, perfil e data, e o aviso de não-previsão. As posições de força sorteadas no concurso anterior ganham o contorno da 7.6, com legenda. Até 35 linhas por coluna e 2 colunas por página (Lotomania em 2 páginas). Nome `tabela-g1-<loteria>-concurso-<n>.pdf`. Só formata o que a tela já tem: nada é recalculado, contrato v1 inalterado | botão ausente sem o G-1; ordem e paginação testadas; xref e `/Length` do PDF válidos; falha de geração/download mostra mensagem |

### Fase 8 — Qualidade, PWA e publicação

| # | Tarefa | Pronto quando |
|---|---|---|
| 8.1 | Instalação como PWA: manifesto, ícones, tela inicial, splash; teste no Android (Chrome) e iOS (Safari) | instalado nos dois sistemas; abre offline |
| 8.2 | Testes ponta a ponta (Playwright) com contrato de teste local: fluxos de início, ranking, conferência, offline, hash inválido | verdes no CI local |
| 8.3 | Desempenho e acessibilidade (Lighthouse): meta PWA válido, acessibilidade ≥ 90, carregamento inicial rápido em 4G | metas atingidas e registradas |
| 8.4 | **Decisão de hospedagem** (em aberto) e deploy do build estático; URL final entra no `app/README.md` | app abre pela URL pública no celular |
| 8.5 | Runbook do front-end no `app/README.md`: contrato mudou de versão, dados atrasados, como atualizar o app, como mudar a URL base | cobre os cenários acima |
| 8.6 | Verificação de contrato no build: teste que roda o app contra a saída real do `sync exportar` (e falha se o contrato mudar sem atualização do app) | quebra de contrato é detectada antes do deploy |

**Pronto quando:** o app instalado no celular e aberto no navegador mostra
os resultados e o ranking do mesmo dia em que o `sync ciclo` publica; abre
sem rede com os últimos dados; confere um jogo salvo; e nenhuma tela sugere
que o índice prevê o sorteio.

### Fase 9 — Fechamento de jogos (pedido do usuário, 2026-11-25)

Decisões do usuário (2026-11-25): fechamento **com garantia** e também com
**grupos de dezenas**, no mesmo fluxo; dezenas escolhidas à mão, com
**sugestão pela Força**; cálculo **no app, em TypeScript** (offline, contrato
v1 e exportação inalterados); **só Lotofácil** nesta fase (Mega-Sena e Quina
ficam para depois; Lotomania fora).

Definições:

- **Fechamento**: dado um conjunto de N dezenas (o *universo*, 16 a 21), gerar
  jogos de 15 dezenas dentro dele. **Garantia G**: se as 15 sorteadas estiverem
  todas no universo, ao menos um jogo faz G pontos ou mais (G de 11 a 14).
  Gerar o menor conjunto possível é um problema de cobertura sem solução
  exata barata: o app gera por heurística (guloso + melhoria local) e **não
  afirma que o conjunto é mínimo**.
- **Garantia verificada, nunca prometida**: depois de gerar, o app confere por
  enumeração se cada sorteio possível dentro do universo (C(N,15), até 54.264
  em N = 21) é coberto, e mostra só a garantia que a conferência confirmou.
- **Restrições por grupos** (opcionais): *fixas* (entram em todos os jogos),
  *grupo junto* (se uma dezena do grupo entra no jogo, entram todas) e *grupo
  limitado* (no máximo K dezenas do grupo por jogo). Com restrições a garantia
  original pode não valer; o app recalcula e mostra a garantia real, ou
  "sem garantia" quando nenhuma se sustenta.
- **Sugestão pela Força**: botão que marca as N dezenas mais bem posicionadas
  da `tabela_geral.json` e sugere grupos a partir dos grupos de evidência da
  7.4. É só ponto de partida editável; o texto diz que a garantia é
  combinatória e **não aumenta a chance de acertar o sorteio**, só organiza a
  cobertura das dezenas escolhidas.
- **Fora do escopo**: valor/custo em reais e prêmios, Mega-Sena e Quina,
  jogos de 16 a 20 dezenas como saída, qualquer mudança no contrato v1.

| # | Tarefa | Pronto quando |
|---|---|---|
| 9.1 | Núcleo puro em `app/src/fechamento/`: tipos, enumeração de combinações, geração (guloso + melhoria local) para universo, G e restrições, verificador independente da garantia | garantias conferidas por força bruta em universos pequenos e por conta à mão; determinístico (mesma entrada, mesmos jogos); restrições respeitadas em todos os jogos |
| 9.2 | Execução fora da thread da tela (Web Worker) com progresso, cancelamento e teto de tempo/jogos | N = 21 não trava a tela em celular modesto; cancelar devolve a tela ao estado anterior; estouro do teto mostra aviso, não resultado parcial como se fosse completo |
| 9.3 | Tela "Fechamento" (aba ou seção em Conferir): volante do universo, escolha de G, grupos (fixas, junto, limitado), resultado com nº de jogos e garantia verificada | 360 px sem rolagem horizontal; alvo de toque >= 44 px; cor nunca é a única informação; textos só em `textos.ts` e sem linguagem proibida |
| 9.4 | Sugestão pela Força: pré-seleção das N melhores e grupos de evidência, editáveis | usa só `tabela_geral.json`; sem o arquivo a tela funciona só manual; texto de não-previsão |
| 9.5 | Saída: salvar os jogos em Meus jogos (respeitando o teto da Lotofácil, 10.000 jogos desde 2026-12-01 — antes 1.000 somando todas as loterias —, com aviso), exportar como texto e conferir contra o histórico | salvar em lote testado, limite avisado antes de gravar; conferência igual à da 6.2 |
| 9.7 | Regra de exclusão por faixa de grupo, com a preset **Moldura e miolo** (pedido do usuário, 2026-11-25). Generaliza o grupo limitado (hoje só máximo) para uma faixa **mínimo–máximo de dezenas do grupo por jogo**, aplicada **antes de gerar**, como restrição do gerador (menos jogos desde o início); a cobertura verificada é recalculada sobre o que sobra e a real é mostrada. Moldura = 01,02,03,04,05,06,10,11,15,16,20,21,22,23,24,25 (16 dezenas, borda do volante 5×5); miolo = 07,08,09,12,13,14,17,18,19 (9 dezenas). Padrão da preset: **9 a 10 dezenas da moldura** e, por consequência, **5 a 6 do miolo** (9+6 = 10+5 = 15); campos editáveis. "Sugestão do histórico": mostra, sem afirmar previsão, em quantos % dos concursos passados a moldura teve a faixa escolhida, calculado no app a partir do `historico.json`. Contraditório com o universo (faixa impossível) é erro com mensagem, como as demais restrições. Vale também ao salvar: os jogos salvos já respeitam a regra | núcleo testado por força bruta (todo jogo gerado respeita a faixa; cobertura verificada confere); faixa impossível e universo sem dezenas do grupo tratados; percentual histórico conferido contra cálculo independente; textos só em `textos.ts`, só "cobertura" e sem linguagem proibida; 360 px sem rolagem horizontal; alvo de toque >= 44 px |
| 9.6 | Entenda e README: parágrafo sobre fechamento, o que a garantia significa e o que não significa; `app/README.md` e este plano atualizados | revisão de linguagem pelo usuário |

**Decisão do usuário 2026-12-01 (tetos de jogos salvos por loteria, 6.3 e 9.5).** O usuário precisa guardar
até cerca de 10.000 jogos da Lotofácil (vindos de fechamentos; um de 21 dezenas com cobertura 14 já gera
1.423) para uma comparação estatística. O teto deixa de ser global (1.000 somando todas as loterias) e passa a
ser **por loteria**: Lotofácil 10.000; Mega-Sena, Quina e Lotomania 1.000 cada (constante única
`MAXIMO_JOGOS_POR_LOTERIA` em `src/jogos/limites.ts`). Consequências: (1) salvar um jogo, salvar um lote e
importar contam só os jogos da MESMA loteria; (2) o arquivo de backup aceita a soma dos tetos (13.000 itens) e
o tamanho máximo sobe para 16 MB (um backup cheio medido: 5,1 MB, com folga de mais que o dobro no pior caso),
para Exportar nunca gerar arquivo que Importar recusa; (3) importar respeita o teto de cada loteria: o que não
cabe fica de fora, a tela mostra quantos e de qual loteria, e nada existente é apagado; (4) a lista de Meus
jogos passa a ser paginada (25 por página, com "Ir para a página"), a validação, a gravação e a conferência
dos laços longos rodam em fatias de 40 ms para a tela não travar com milhares de jogos. Contrato v1 inalterado
(o arquivo de backup é formato do app, não do contrato).

**Nota 6.3, pedido do usuário 2026-12-01 (apagar todos os jogos de uma loteria).** Meus jogos ganha "Apagar
todos os jogos desta loteria". Regras: (1) apaga só os jogos da loteria selecionada na tela, nunca as outras
(`RepositorioJogos.apagarDaLoteria(loteria)`, devolve a contagem; registros inválidos do banco continuam sendo
pulados, nunca apagados); (2) confirmação em folha (`FolhaModal`) com a contagem e a loteria, aviso de que não
há outra cópia sem arquivo exportado, "Exportar antes" (a exportação existente: o arquivo traz TODAS as
loterias, e o texto diz isso), botão destrutivo "Apagar N jogos" e Cancelar com o foco inicial; (3) **sem
desfazer no lote** (decisão: guardar até 10.000 jogos na memória só para desfazer dobra o uso de memória e
convive mal com falha de gravação; a proteção é a confirmação forte e o "Exportar antes", e o arquivo
exportado é o caminho de volta; o desfazer de um jogo individual continua); (4) uma transação no IndexedDB, com
os `delete` em fatias de 40 ms (`lib/cooperativo.ts`); (5) depois de apagar a lista é relida do banco (falha
não deixa lista falsa), o estado vazio é o já existente, a Início recalcula as novidades ao ser aberta
(`recalcularNovidades`) e as outras loterias não mudam; botão desabilitado sem jogos; (6) alvos de 44 px, texto
falado ("Apagando…", contagem na mensagem), o botão tem contorno e texto na cor de erro mas o rótulo é que
informa. Contrato v1 inalterado.

**Decisão do usuário 2026-11-27 (navegação, Fase 9).** O Fechamento deixa de ser seção da Conferir e vira **aba própria** (`#/fechamento?loteria=lotofacil`), no lugar da Entenda na barra: Início, Força, Conferir, Estatísticas, Fechamento. A Conferir volta a ter só Conferir jogo, Histórico e Meus jogos; um link antigo `#/conferir?...&secao=fechamento` cai em Conferir jogo, sem erro (seção desconhecida = padrão). A Entenda continua com a rota `#/entenda` (links internos e a seção Instalar o app não mudam), mas sai da barra e é aberta por um botão de ajuda ("?", rótulo "Entenda como o app funciona") no cabeçalho, ao lado do seletor de tema: é um link de hash, então o botão voltar do navegador funciona. Na Entenda o botão fica marcado (`aria-current="page"`, fundo e anel) e **nenhuma aba da barra fica ativa** (escolha mais simples e honesta: a Entenda não pertence a nenhuma aba). Ícone novo `fechamento` (grade de quatro quadros). Tela, lógica de fechamento e contrato v1 inalterados.

**Decisão do usuário 2026-11-25 (grupos de dezenas, 9.3/9.7).** Os seletores de
fixas, grupo junto e grupo limitado oferecem **as 25 dezenas**, estejam ou não no
universo (a regra por faixa da 9.7 já contava só as dezenas de dentro). As de fora
levam a marca em texto "fora" (e rótulo "fora do universo" para leitor de tela) e
continuam selecionáveis. Semântica:

1. **Limitado e faixa**: dezena fora do universo não conta; a tela diz quantas
   dezenas do grupo estão no universo (e avisa quando nenhuma está: o grupo não
   restringe nada).
2. **Junto**: dezena de fora nunca entra em jogo; o grupo vale só com as de dentro.
   Com menos de 2 dentro, não restringe nada e a tela avisa em texto, sem erro.
3. **Fixas**: fixa fora do universo é contraditória. Marcar uma de fora a leva ao
   universo se couber (mesmo comportamento de antes); com o universo cheio (21) a
   marca é recusada com aviso. Se o universo mudar e deixar uma fixa de fora, a
   tela avisa e bloqueia Calcular até resolver (o núcleo continua recusando a fixa
   de fora com erro `restricao`).
4. **Mudar o universo não apaga nada** dos grupos nem do rascunho: os grupos podem
   ser montados antes ou depois do universo. O núcleo faz a interseção com o
   universo ao gerar (`gerador.ts`) e o estado guardado entre visitas
   (`estado-fechamento.ts`) mantém as dezenas de fora.
5. A **sugestão pela Força** e os grupos de evidência (9.4) continuam restritos ao
   universo sugerido.

**Decisão do usuário 2026-11-27 (sugestão pela Força mantém as fixas, 9.4).** Ao
sugerir N dezenas, o universo = as fixas marcadas + as melhores da `tabela_geral`
(menor posição) que ainda não são fixas, até completar N, em ordem crescente de
dezena. Fixas == N: o universo é só as fixas. Fixas > N: o universo **não é
sobrescrito** e a tela mostra aviso em texto (não é erro) dizendo que as fixas
superam o tamanho pedido e sugerindo aumentar N ou remover fixas. A mensagem diz
quantas dezenas vieram da Força e quantas foram mantidas por serem fixas (sem
fixas, a mensagem é a de antes). Depois da sugestão nunca sobra fixa fora do
universo; o bloqueio de Calcular por fixa fora vale só quando o usuário mexe no
universo à mão (item 3). Os grupos de evidência seguem restritos ao universo.
Isto substitui, para a sugestão, o cenário antigo "sugestão deixa fixa fora".

## Ordem e dependências

Fase 9 depende só das Fases 6 (jogos salvos, conferência) e 7.4 (grupos de
evidência); 9.1 → 9.2 → 9.3 → 9.4/9.5 → 9.6.

4 → 5 → 6 → 7 → 8. Dentro da Fase 4, a 4.5 (mockups) pode andar em paralelo
com a 4.2/4.3, mas as telas só começam depois dela. A 6 e a 7 dependem só da
camada de dados da 4.2 e podem trocar de ordem. O back-end só muda se o
front-end pedir **campo novo opcional** no contrato (ex.: evidência do índice
B em `tabela_geral.json`, hoje fora): o pedido vira tarefa na Fase 2 e entra
em `docs/contrato-v1.md` antes.

## Agentes e skills

Falta um agente de domínio para o front-end. Proposta: `engenheiro-app`
(Fases 4 a 8; Read/Edit/Write/Bash; usa `contrato-dados` e o `auditor-contrato`
para conferir leitura), a criar em `.claude/agents/` antes da 4.1, e ajustar
o `orquestrador` para delegar a ele. O gate de qualidade do app (lint, tipos,
Vitest, build) entra na skill `verificar` quando `app/` existir.

## Decisões em aberto

- ~~Hospedagem do app~~ — decidido em 2026-10-15: GitHub Pages, deploy por GitHub Actions a partir da `main` do repositório `edxgar48/rust_bot` (público); URL esperada `https://edxgar48.github.io/rust_bot/` (8.4).
- ~~Biblioteca de gráficos~~ — decidido em 2026-10-15: SVG próprio, sem dependência (7.2).
- Estilo visual e identidade (4.5).
- ~~Backup dos jogos salvos~~ — decidido em 2026-10-15: o backup é o arquivo exportado (sem nuvem); o app avisa que os jogos ficam só no aparelho (6.3).

## Backlog do front-end

- Notificação de concurso novo (push exige servidor; avaliar alternativas).
- Evidência do índice (B) na tela de ranking, depois de entrar no contrato.
- Popularidade e rateio (depende da fase de premiação do back-end).
- Outras loterias (depende do back-end).
- Empacotar como app de loja (Capacitor/TWA), se o PWA não bastar.
- Tradução e internacionalização.
