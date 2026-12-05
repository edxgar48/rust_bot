// Todos os textos de interface ficam neste módulo.
import type {
  ChaveComponente,
  DirecaoEvidencia,
  GrauEvidencia,
  Normalizacao,
} from '../dados/tipos';
import { MAXIMO_JOGOS_OUTRAS_LOTERIAS, MAXIMO_JOGOS_POR_LOTERIA } from '../jogos/limites';

const milhares = (n: number): string => n.toLocaleString('pt-BR');

/** "até 10.000 jogos da Lotofácil e 1.000 de cada outra loteria" (os tetos vêm de `jogos/limites`). */
const TETOS_POR_LOTERIA = `até ${milhares(MAXIMO_JOGOS_POR_LOTERIA.lotofacil)} jogos da Lotofácil e ${milhares(MAXIMO_JOGOS_OUTRAS_LOTERIAS)} de cada outra loteria`;

// "dezena 12, com 9 vezes" / "dezenas 05 e 12, com 9 vezes cada" / "7 dezenas empatadas, com 9 vezes cada".
function resumoExtremo(dezenas: readonly string[], quantas: number, vezes: number): string {
  const unidade = vezes === 1 ? 'vez' : 'vezes';
  if (quantas <= 1) return `dezena ${dezenas[0] ?? ''}, com ${vezes} ${unidade}`;
  if (dezenas.length === 0) return `${quantas} dezenas empatadas, com ${vezes} ${unidade} cada`;
  const ultima = dezenas[dezenas.length - 1] ?? '';
  const lista = dezenas.length === 1 ? ultima : `${dezenas.slice(0, -1).join(', ')} e ${ultima}`;
  return `dezenas ${lista}, com ${vezes} ${unidade} cada`;
}

// "Perfil padrao_v1 · janela de 50 concursos" (janela 0 = histórico total).
function descreverPerfilJanela(perfil: string, janela: number): string {
  return janela === 0
    ? `Perfil ${perfil} · histórico total`
    : `Perfil ${perfil} · janela de ${janela} ${janela === 1 ? 'concurso' : 'concursos'}`;
}

export const textos = {
  appNome: 'Fezinha',
  navegacao: 'Navegação principal',
  abas: {
    inicio: 'Início',
    forca: 'Força',
    conferir: 'Conferir',
    estatisticas: 'Estatísticas',
    fechamento: 'Fechamento',
  },
  // Botão de ajuda do cabeçalho: abre a tela Entenda (#/entenda), que não fica na barra.
  ajuda: {
    abrirEntenda: 'Entenda como o app funciona',
  },
  sincronizacao: {
    titulo: 'Situação dos dados',
    sincronizando: (data: string | null) =>
      data === null
        ? 'Verificando atualizações…'
        : `Verificando atualizações… Mostrando dados de ${data}.`,
    atualizado: (data: string) => `Atualizado em ${data}.`,
    semRede: (data: string | null) =>
      data === null
        ? 'Sem rede, mostrando os últimos dados salvos.'
        : `Sem rede, mostrando dados de ${data}.`,
    recusado: (data: string | null) =>
      data === null
        ? 'Dado recusado (falha de conferência), mantendo os anteriores.'
        : `Dado recusado (falha de conferência), mantendo os anteriores, de ${data}.`,
    semDados: 'Ainda sem dados. Conecte-se à internet para baixar a primeira vez.',
    armazenamentoVolatil:
      'Este navegador não permite guardar dados neste aparelho (modo privado ou bloqueado). Os dados valem só até fechar o app.',
    atualizacaoDisponivel: 'Nova versão do app pronta. Ela vale na próxima vez que você abrir.',
  },
  loterias: {
    lotofacil: 'Lotofácil',
    megasena: 'Mega-Sena',
    quina: 'Quina',
    lotomania: 'Lotomania',
  },
  inicio: {
    titulo: 'Resultados',
    concursoData: (concurso: number, data: string) => `Concurso ${concurso} · ${data}`,
    dezenasSorteadas: (loteria: string) => `Dezenas sorteadas na ${loteria}`,
    semResultado: 'Sem dezenas guardadas para este concurso.',
    semLoteria: 'Ainda sem dados desta loteria',
    carregando: 'Carregando resultados…',
    atualizar: 'Atualizar',
    atualizando: 'Atualizando…',
    tentarDeNovo: 'Tentar de novo',
  },
  forca: {
    titulo: 'Tabela de força',
    subtitulo: (proximo: number, ultimoSorteado: number) =>
      `Próximo concurso ${proximo}, com dados até o ${ultimoSorteado}`,
    perfilJanela: descreverPerfilJanela,
    rotuloLoteria: 'Loteria',
    rotuloVisao: 'Forma de exibição',
    visaoLista: 'Lista',
    visaoVolante: 'Volante',
    colunas: {
      posicao: 'Pos.',
      dezena: 'Dez.',
      variacao: 'Variação',
      jogo: 'Jogo',
      indice: 'Índice',
      evidencia: 'Evidência (grau · direção)',
      // Cabeçalho da primeira coluna quando a lista está ordenada pelo G-1.
      g1: 'G-1',
      // Lista ordenada pelo G-1: a variação é a da dezena no G-1; o índice segue o da Força.
      variacaoG1: 'Variação (G‑1)',
      indiceForca: 'Índice de Força',
    },
    // PDF da tabela G-1, para imprimir e comparar com o sorteio depois. Só existe com o G-1 na tela.
    pdf: {
      botao: 'Baixar PDF do G-1',
      baixado: (arquivo: string) => `PDF salvo: ${arquivo}.`,
      falhou: 'Não foi possível gerar o PDF neste aparelho.',
      titulo: (loteria: string) => `Tabela G-1 · ${loteria}`,
      subtitulo: (proximo: number, ultimoSorteado: number) =>
        `Para o concurso ${proximo} · dados até o concurso ${ultimoSorteado}`,
      geradoEm: (data: string) => `Gerado em ${data}`,
      colunas: { g1: 'G-1', dezena: 'Dezena', forca: 'Força', variacao: 'Var. G-1' },
      aviso:
        'O G-1 descreve o passado e não prevê o sorteio. Cada sorteio é independente. Guarde esta folha para comparar com o resultado do concurso.',
      pagina: (atual: number, total: number) => `Página ${atual} de ${total}`,
    },
    // G-1 (7.8): um dado extra da lista, do ranking_posicoes.json. Descreve o passado.
    ordem: {
      rotuloGrupo: 'Ordenar por',
      forca: 'Força',
      g1: 'G-1',
      anunciadaForca: 'Lista ordenada pela posição na tabela de força.',
      anunciadaG1: 'Lista ordenada pelo G-1.',
    },
    g1: {
      // Selo da linha ordenada por força: o G-1 da dezena.
      selo: (g1: number) => `G-1 ${g1}º`,
      seloFalado: (g1: number) => `G-1: ${g1}º lugar`,
      // Selo da linha ordenada por G-1: a posição na tabela de força.
      seloForca: (posicao: number) => `Força ${posicao}º`,
      seloForcaFalado: (posicao: number) => `Tabela de força: ${posicao}º lugar`,
      // Variação da dezena no G-1 (lista ordenada por G-1), para leitor de tela.
      subiu: (n: number) => `subiu ${n} ${n === 1 ? 'posição' : 'posições'} no G-1`,
      caiu: (n: number) => `caiu ${n} ${n === 1 ? 'posição' : 'posições'} no G-1`,
      igual: 'manteve a posição no G-1',
      semVariacao: 'sem concurso anterior para comparar no G-1',
      // O índice da linha é sempre o de Força (o G-1 não tem total publicado).
      indiceForcaFalado: 'Índice de Força',
      // Primeira coluna da linha ordenada por G-1.
      posicaoFalada: (g1: number) => `G-1: ${g1}º lugar`,
    },
    // Montar um jogo a partir da tabela (7.5): só uma conveniência para marcar dezenas.
    rascunho: {
      inserida: (dezena: string) => `Dezena ${dezena} inserida no jogo.`,
      removida: (dezena: string) => `Dezena ${dezena} removida do jogo.`,
      cheio: (dezena: string, maximo: number) =>
        `Dezena ${dezena} não inserida: limite de ${maximo} dezenas por jogo. Remova uma para inserir outra.`,
      contador: (quantidade: number) =>
        `${quantidade} ${quantidade === 1 ? 'dezena' : 'dezenas'} no jogo`,
      abrir: 'Abrir em Conferir',
    },
    legendaPosicoesSorteadas: (ultimoSorteado: number) =>
      `Borda: posição ocupada, antes do concurso ${ultimoSorteado}, por uma dezena sorteada nele`,
    posicaoSorteada: 'posição sorteada no concurso anterior',
    lista: (loteria: string, quantidade: number) =>
      `Ranking das ${quantidade} dezenas da ${loteria}`,
    carregando: 'Carregando a tabela de força…',
    tentarDeNovo: 'Tentar de novo',
    tentando: 'Tentando…',
    semLoteria: 'Ainda sem dados desta loteria.',
    recusadoSemAnterior:
      'O arquivo desta loteria foi recusado (falha de conferência) e não há versão anterior guardada.',
  },
  // Histórico de concursos (aba Conferir, 6.1).
  historico: {
    titulo: 'Histórico de concursos',
    subtitulo: (quantidade: number, primeiro: number, ultimo: number) =>
      `${quantidade.toLocaleString('pt-BR')} concursos, do ${primeiro} ao ${ultimo}`,
    rotuloLoteria: 'Loteria',
    carregando: 'Carregando o histórico…',
    tentarDeNovo: 'Tentar de novo',
    semLoteria: 'Ainda sem dados desta loteria.',
    recusadoSemAnterior:
      'O histórico desta loteria foi recusado (falha de conferência) e não há versão anterior guardada.',
    busca: {
      titulo: 'Buscar um concurso',
      rotuloModo: 'Buscar por',
      modoConcurso: 'Número',
      modoData: 'Data',
      campoConcurso: 'Número do concurso',
      campoData: 'Data do sorteio',
      exemploConcurso: 'Ex.: 3000',
      exemploData: 'dd/mm/aaaa',
      buscar: 'Buscar',
      limpar: 'Limpar busca',
      ativaConcurso: (numero: number) => `Busca: concurso ${numero}`,
      ativaData: (data: string) => `Busca: sorteios de ${data}`,
      formatoConcurso: 'Digite o número do concurso, só com algarismos. Exemplo: 3000.',
      formatoData: 'Digite a data como dia/mês/ano. Exemplo: 13/10/2026.',
      dataInexistente: (data: string) => `${data} não é uma data do calendário.`,
      concursoInexistente: (numero: number, primeiro: number, ultimo: number) =>
        `Não existe o concurso ${numero}. Esta loteria tem os concursos de ${primeiro} a ${ultimo}.`,
      dataSemSorteio: (data: string) => `Não houve sorteio em ${data}.`,
      vizinhoAnterior: (concurso: number, data: string) =>
        `Sorteio anterior mais próximo: concurso ${concurso}, em ${data}.`,
      vizinhoSeguinte: (concurso: number, data: string) =>
        `Sorteio seguinte mais próximo: concurso ${concurso}, em ${data}.`,
    },
    filtro: {
      titulo: 'Filtrar por dezenas',
      escolhidas: (quantidade: number) =>
        quantidade === 0
          ? 'nenhuma escolhida'
          : `${quantidade} ${quantidade === 1 ? 'escolhida' : 'escolhidas'}`,
      intro:
        'Toque nas dezenas para ver só os concursos em que todas elas saíram juntas. É uma consulta ao passado.',
      limite: (maximo: number) =>
        `Limite de ${maximo} dezenas: é quantas saem em cada concurso. Desmarque uma para trocar.`,
      limpar: 'Limpar dezenas',
      ativas: (dezenas: string) => `Dezenas escolhidas: ${dezenas}`,
    },
    contagem: {
      tudo: (total: number) =>
        `${total.toLocaleString('pt-BR')} ${total === 1 ? 'concurso' : 'concursos'}, do mais recente ao mais antigo`,
      encontrados: (encontrados: number, total: number) =>
        `${encontrados.toLocaleString('pt-BR')} ${encontrados === 1 ? 'concurso encontrado' : 'concursos encontrados'}, de ${total.toLocaleString('pt-BR')}, do mais recente ao mais antigo`,
      nenhumCurto: 'Nenhum concurso encontrado.',
      nenhum: (busca: boolean, filtro: boolean) =>
        busca && filtro
          ? 'Nenhum concurso corresponde à busca e às dezenas escolhidas.'
          : busca
            ? 'Nenhum concurso corresponde à busca.'
            : 'Nenhum concurso tem todas as dezenas escolhidas.',
    },
    lista: (loteria: string, resultados: number) =>
      `Concursos da ${loteria}: ${resultados.toLocaleString('pt-BR')} ${resultados === 1 ? 'resultado' : 'resultados'}`,
    concurso: (numero: number) => `Concurso ${numero}`,
    // Leitura da linha por leitor de tela (as bolas são só visuais).
    dezenasDoConcurso: (dezenas: string, filtradas: string | null) =>
      filtradas === null
        ? `Dezenas sorteadas: ${dezenas}.`
        : `Dezenas sorteadas: ${dezenas}. Dezenas do filtro neste concurso: ${filtradas}.`,
  },
  // Aba Estatísticas (7.2). Tudo descreve o passado; nada aqui diz o que vai sair.
  estatisticas: {
    titulo: 'Estatísticas',
    subtitulo: (loteria: string, tamanho: number, todos: boolean) =>
      todos
        ? `${loteria} · todos os ${tamanho.toLocaleString('pt-BR')} concursos`
        : tamanho === 1
          ? `${loteria} · último concurso`
          : `${loteria} · últimos ${tamanho.toLocaleString('pt-BR')} concursos`,
    // Anunciado por leitor de tela quando a loteria ou a janela muda (região viva, curta).
    anuncio: (loteria: string, tamanho: number, todos: boolean) =>
      todos
        ? `Mostrando ${loteria}, todos os ${tamanho.toLocaleString('pt-BR')} concursos.`
        : `Mostrando ${loteria}, ${tamanho === 1 ? 'último concurso' : `últimos ${tamanho.toLocaleString('pt-BR')} concursos`}.`,
    rotuloLoteria: 'Loteria',
    rotuloSecao: 'Seção',
    secaoFrequencia: 'Frequência e atraso',
    secaoEvidencia: 'Por evidência',
    secaoRanking: 'Taxa histórica',
    rotuloJanela: 'Quantos concursos considerar',
    janelas: { '10': '10', '50': '50', '100': '100', total: 'Todos' },
    carregando: 'Carregando as estatísticas…',
    tentarDeNovo: 'Tentar de novo',
    semLoteria: 'Ainda sem dados desta loteria.',
    recusadoSemAnterior:
      'O histórico desta loteria foi recusado (falha de conferência) e não há versão anterior guardada.',
    semConcursos: 'Esta loteria ainda não tem concursos para calcular.',
    frequencia: {
      titulo: 'Quantas vezes cada dezena saiu',
      graficoRotulo: (
        loteria: string,
        dezenas: number,
        tamanho: number,
        esperado: string,
        faixa?: { readonly inferior: number; readonly superior: number } | null,
      ) =>
        `Gráfico de barras: quantas vezes cada uma das ${dezenas} dezenas da ${loteria} saiu em ${tamanho.toLocaleString('pt-BR')} ${tamanho === 1 ? 'concurso' : 'concursos'}. Esperado ao acaso: ${esperado} vezes por dezena${faixa ? `, com faixa do acaso de ${faixa.inferior} a ${faixa.superior} vezes` : ''}. Os destaques estão na legenda e todos os valores, na tabela logo abaixo.`,
      legendaEsperado: (esperado: string) =>
        `Linha tracejada: ${esperado} vezes, o esperado ao acaso`,
      // Faixa do acaso (7.3): quantis exatos da binomial; a cobertura real é sempre >= 95%.
      legendaFaixa: (inferior: number, superior: number) =>
        `Faixa sombreada: de ${inferior} a ${superior} vezes. Só por acaso, cada dezena tem pelo menos 95% de chance de ficar aqui.`,
      legendaForaDaFaixa: 'Traço grosso no topo da barra: dezena fora da faixa',
      faixaLarga: (tamanho: number) =>
        `Com ${tamanho === 1 ? 'só 1 concurso' : `só ${tamanho.toLocaleString('pt-BR')} concursos`} a faixa é larga: o acaso explica quase qualquer resultado.`,
      // Só números e fatos: o esperado ao acaso é uma média e varia de janela para janela; as
      // dezenas de um sorteio não são independentes, então o texto NÃO julga se a contagem
      // observada é "normal" ou rara.
      resumoAcaso: (fora: number, esperado: string) =>
        `${fora === 0 ? 'Nenhuma dezena ficou' : fora === 1 ? '1 dezena ficou' : `${fora} dezenas ficaram`} fora da faixa. Ao acaso, o esperado é cerca de ${esperado} fora; esse número varia de janela para janela. Como muitas dezenas são comparadas de uma vez, algumas podem ficar fora só por acaso. Estar fora da faixa não quer dizer dezena especial e não ajuda a prever o sorteio.`,
      foraAbaixo: (dezenas: string) => `Abaixo da faixa: ${dezenas}.`,
      foraAcima: (dezenas: string) => `Acima da faixa: ${dezenas}.`,
      foraMais: (quantas: number) => `e mais ${quantas}`,
      legendaMaior: 'Maior número de vezes',
      legendaMenor: 'Menor número de vezes',
      eixoDezenas: 'Dezena',
      eixoVezes: 'Vezes',
      resumo: {
        // `dezenas`: as dezenas do extremo, já com dois dígitos; `quantas`: quantas empatam.
        maior: (dezenas: readonly string[], quantas: number, vezes: number) =>
          `Mais vezes: ${resumoExtremo(dezenas, quantas, vezes)}.`,
        menor: (dezenas: readonly string[], quantas: number, vezes: number) =>
          `Menos vezes: ${resumoExtremo(dezenas, quantas, vezes)}.`,
        iguais: (vezes: number) =>
          `Todas as dezenas saíram ${vezes} ${vezes === 1 ? 'vez' : 'vezes'}.`,
      },
      explicacao:
        'É normal que as barras fiquem acima ou abaixo da linha tracejada: num sorteio aleatório, umas dezenas saem mais e outras menos por acaso, e a diferença é maior quando há poucos concursos. Isso não mostra que alguma dezena tenha mais ou menos chance no próximo concurso.',
      tabelaResumo: 'Ver como tabela',
      tabelaLegenda: (loteria: string, esperado: string) =>
        `Vezes que cada dezena da ${loteria} saiu. Esperado ao acaso: ${esperado} vezes por dezena.`,
      tabelaLegendaFaixa: (inferior: number, superior: number) =>
        `A faixa do acaso vai de ${inferior} a ${superior} vezes.`,
      colDentro: 'Dentro da faixa?',
      posicao: { dentro: 'Sim', abaixo: 'Não, abaixo', acima: 'Não, acima' },
      tabelaRegiao: 'Tabela de frequência por dezena (rolável)',
      colDezena: 'Dezena',
      colVezes: 'Vezes',
      colDiferenca: 'Diferença',
    },
    // Observado × esperado ao acaso (7.3), em Pares e em Repetidas do anterior.
    comparacao: {
      legendaObservado: (sorteios: number) =>
        `Barra cheia: observado em ${sorteios.toLocaleString('pt-BR')} ${sorteios === 1 ? 'sorteio' : 'sorteios'}`,
      legendaEsperado: 'Barra vazada com hachura: esperado ao acaso',
      rotulo: (o: string, sorteios: number) =>
        `Barras emparelhadas: percentual dos ${sorteios.toLocaleString('pt-BR')} ${sorteios === 1 ? 'sorteio' : 'sorteios'} com cada quantidade de ${o}, observado e esperado ao acaso. Os valores estão na tabela logo abaixo.`,
      eixo: (o: string) => `Quantidade de ${o} no sorteio`,
      explicacao:
        'O acaso também faz as barras cheias diferirem das vazadas, mais ainda com poucos sorteios. Isso é normal e não mostra tendência para o próximo concurso.',
      valoresRaros:
        'Valores com menos de 0,05% de chance ao acaso e nenhuma ocorrência só aparecem na tabela.',
      tabelaResumo: 'Ver como tabela',
      tabelaRegiao: (o: string) => `Tabela de ${o} por sorteio: observado e esperado ao acaso`,
      tabelaLegenda: (o: string, sorteios: number) =>
        `Sorteios com cada quantidade de ${o}, observados em ${sorteios.toLocaleString('pt-BR')} e esperados ao acaso.`,
      colValor: (o: string) => o.charAt(0).toUpperCase() + o.slice(1),
      colObservado: 'Observado',
      colObservadoPct: '% observado',
      colEsperado: 'Esperado',
      colEsperadoPct: '% ao acaso',
      pares: 'pares',
      repetidas: 'repetidas',
    },
    pares: {
      titulo: 'Pares por sorteio',
      media: 'Média na janela',
      esperado: 'Esperado ao acaso',
      nota: (k: number) => `Quantas das ${k} dezenas de cada sorteio são pares.`,
    },
    repetidas: {
      titulo: 'Repetidas do anterior',
      media: 'Média na janela',
      esperado: 'Esperado ao acaso',
      nota: (comparacoes: number) =>
        `Dezenas que também saíram no concurso anterior, em ${comparacoes.toLocaleString('pt-BR')} ${comparacoes === 1 ? 'comparação' : 'comparações'}.`,
      semDados: 'Precisa de pelo menos 2 concursos na janela.',
    },
    soma: {
      titulo: 'Soma das dezenas',
      media: 'Média',
      esperado: 'Esperado ao acaso',
      minimo: 'Menor soma',
      maximo: 'Maior soma',
      nota: 'Soma das dezenas de cada sorteio.',
      // Comparação com o acaso (7.3): distribuição exata da soma de K dezenas distintas.
      acaso: {
        eixo: 'Soma das dezenas do sorteio',
        rotulo: (inferior: number, superior: number, esperado: string, sorteios: number) =>
          `Escala de somas: faixa do acaso de ${inferior} a ${superior}, média esperada ${esperado}, com a média e os extremos de ${sorteios.toLocaleString('pt-BR')} ${sorteios === 1 ? 'sorteio' : 'sorteios'} marcados. Os valores estão na tabela logo abaixo.`,
        legendaFaixa: (inferior: number, superior: number) =>
          `Faixa hachurada: somas de ${inferior} a ${superior}. Só por acaso, cada sorteio tem pelo menos 95% de chance de somar dentro dela.`,
        legendaEsperado: (esperado: string) =>
          `Linha tracejada: ${esperado}, a média esperada ao acaso`,
        legendaMedia: (media: string) => `Losango: média da janela (${media})`,
        legendaExtremos: (minimo: string, maximo: string) =>
          `Círculos vazados: menor (${minimo}) e maior (${maximo}) soma da janela`,
        dentro: (dentro: number, sorteios: number, percentual: string, esperado: string) =>
          `${sorteios === 1 ? 'No único sorteio' : `Dos ${sorteios.toLocaleString('pt-BR')} sorteios`}, ${dentro.toLocaleString('pt-BR')} (${percentual}) ${dentro === 1 ? 'somou' : 'somaram'} dentro da faixa; ao acaso se esperam cerca de ${esperado}.`,
        explicacao: (fora: string) =>
          `O acaso faz essa fração variar, mais ainda com poucos sorteios. Com muitos sorteios, a menor e a maior soma costumam ficar fora da faixa, porque cerca de ${fora} dos sorteios somam fora dela só por acaso. Isso não mostra tendência para o próximo concurso.`,
        tabelaResumo: 'Ver como tabela',
        tabelaRegiao: 'Tabela da soma das dezenas: observado e esperado ao acaso',
        tabelaLegenda: (sorteios: number) =>
          `Soma das dezenas em ${sorteios.toLocaleString('pt-BR')} ${sorteios === 1 ? 'sorteio' : 'sorteios'}, comparada com a faixa do acaso.`,
        colMedida: 'Medida',
        colValor: 'Valor',
        colSituacao: 'Em relação à faixa',
        linhaFaixa: 'Faixa do acaso (pelo menos 95% dos sorteios)',
        linhaEsperado: 'Média esperada ao acaso',
        linhaMedia: 'Média da janela',
        linhaMinimo: 'Menor soma da janela',
        linhaMaximo: 'Maior soma da janela',
        linhaDentro: 'Sorteios com soma dentro da faixa',
        faixaValor: (inferior: number, superior: number) => `${inferior} a ${superior}`,
        dentroValor: (dentro: number, sorteios: number, percentual: string) =>
          `${dentro.toLocaleString('pt-BR')} de ${sorteios.toLocaleString('pt-BR')} (${percentual})`,
        dentroSituacao: (esperado: string) => `ao acaso, cerca de ${esperado}`,
        posicao: { dentro: 'Dentro', abaixo: 'Abaixo', acima: 'Acima' },
        semSituacao: '-',
      },
    },
    atraso: {
      titulo: 'Há mais tempo sem sair',
      intro:
        'Quantos concursos se passaram desde a última vez que cada dezena saiu. É uma contagem do passado.',
      item: (dezena: string, concursos: number) =>
        concursos === 0
          ? `Dezena ${dezena}: saiu no último concurso`
          : `Dezena ${dezena}: ${concursos.toLocaleString('pt-BR')} ${concursos === 1 ? 'concurso' : 'concursos'} sem sair`,
      listaRotulo: 'Dezenas que estão há mais tempo sem sair',
      semAparicao: (quantas: number, tamanho: number) =>
        `${quantas === 1 ? 'Não saiu' : 'Não saíram'} ${tamanho === 1 ? 'no último concurso' : `nos últimos ${tamanho.toLocaleString('pt-BR')} concursos`}: ${quantas} ${quantas === 1 ? 'dezena' : 'dezenas'}`,
      semAparicaoNenhuma: (tamanho: number) =>
        `Todas as dezenas saíram pelo menos uma vez ${tamanho === 1 ? 'no último concurso' : `nos últimos ${tamanho.toLocaleString('pt-BR')} concursos`}.`,
      semAparicaoAviso: (quantas: number) =>
        quantas === 1
          ? 'Esta dezena passou da janela inteira sem sair, então o atraso dela é maior que o da lista acima.'
          : 'Estas dezenas passaram da janela inteira sem sair, então o atraso delas é maior que o da lista acima.',
      nota: 'Cada sorteio é independente: ficar muito tempo sem sair não faz uma dezena ter mais chance de sair.',
      // Comparação com o acaso (7.3): P(atraso >= a) = (1 − K/total)^a, cada concurso independente.
      acaso: {
        chance: (atraso: number, chance: string) =>
          `Ao acaso, a chance de uma dezena ficar ${atraso.toLocaleString('pt-BR')} ${atraso === 1 ? 'concurso' : 'concursos'} ou mais sem sair é ${chance}.`,
        resumoMaior: (total: number, atraso: number, esperado: string) =>
          `Entre as ${total} dezenas, o número esperado ao acaso com atraso de ${atraso.toLocaleString('pt-BR')} ${atraso === 1 ? 'concurso' : 'concursos'} ou mais é ${esperado}.`,
        semAparicao: (tamanho: number, chance: string, total: number, esperado: string) =>
          `Ao acaso, a chance de uma dezena ficar ${tamanho === 1 ? '1 concurso' : `${tamanho.toLocaleString('pt-BR')} concursos`} sem sair é ${chance}. Entre as ${total} dezenas, o número esperado nessa situação é ${esperado}.`,
        independente: (porConcurso: string) =>
          `Seja qual for o atraso, a chance de a dezena sair segue sendo de ${porConcurso} em cada concurso. Estes números só mostram quanto atraso o acaso produz sozinho.`,
        menosDe: 'menos de 0,1%',
        menosDeEsperado: 'menos de 0,1',
      },
    },
  },
  // Seção "Por evidência" da aba Estatísticas (7.4). Descreve o passado; agrupar não prevê o sorteio.
  evidencia: {
    anuncio: (loteria: string) => `Mostrando ${loteria}, dezenas agrupadas por evidência.`,
    carregando: 'Carregando a tabela de força…',
    tentarDeNovo: 'Tentar de novo',
    semLoteria: 'Ainda sem dados desta loteria.',
    recusadoSemAnterior:
      'O arquivo desta loteria foi recusado (falha de conferência) e não há versão anterior guardada.',
    semDezenas: 'A tabela de força desta loteria não traz dezenas.',
    perfilJanela: (perfil: string, janela: number) =>
      `${descreverPerfilJanela(perfil, janela)} (o do motor; não muda com a janela de Frequência e atraso)`,
    intro:
      'Cada grupo junta as dezenas que têm o mesmo grau e a mesma direção de evidência na tabela de força. Dentro do grupo, as dezenas seguem a ordem de posição da tabela (1º = maior índice).',
    explicacao:
      'O grau mede quanto os dados convencem da hipótese que eles favorecem (viés ou acaso), e não o tamanho do desvio. "Viés" não diz se a dezena saiu mais ou menos que o esperado. Para o acaso, "muito fraca" (Mega-Sena, Quina e Lotomania) e "fraca" (Lotofácil) já são o máximo que os dados podem dar a favor dele; por isso quase todas as dezenas ficam em graus fracos. Agrupar não prevê o sorteio, e nenhum grupo tem mais chance de sair que outro.',
    ordem: 'A ordem dos grupos segue o grau da evidência, não a chance de a dezena sair.',
    resumo: {
      titulo: 'Quantas dezenas em cada grupo',
      lista: (total: number) => `Dezenas por grupo de evidência, de ${total} no total`,
      fracos: (fracos: number, total: number) =>
        `${fracos} de ${total} ${total === 1 ? 'dezena está' : 'dezenas estão'} nos graus "muito fraca" ou "fraca".`,
    },
    grupo: {
      semEvidencia: 'Sem evidência calculada',
      contagem: (quantidade: number) => `${quantidade} ${quantidade === 1 ? 'dezena' : 'dezenas'}`,
      lista: (grupo: string, quantidade: number) =>
        `${quantidade} ${quantidade === 1 ? 'dezena' : 'dezenas'} do grupo ${grupo}, em ordem de posição`,
      semEvidenciaNota:
        'A tabela não traz grau nem direção de evidência para estas dezenas. Isso quer dizer "sem cálculo", e não "evidência fraca".',
    },
  },
  // Seção "Taxa histórica" da aba Estatísticas (7.7): o ranking_taxa.json como veio. Descreve o
  // passado; o esperado de qualquer ranking feito com essas taxas é não superar o acaso.
  rankingTaxa: {
    anuncio: (loteria: string) => `Mostrando ${loteria}, ranking por taxa histórica.`,
    carregando: 'Carregando o ranking por taxa histórica…',
    tentarDeNovo: 'Tentar de novo',
    semLoteria: 'Ainda sem dados desta loteria.',
    naoPublicado:
      'O ranking por taxa histórica não foi publicado para esta loteria. Isso não é um erro: ele só aparece quando é gerado em dia com o último concurso. As outras abas e seções continuam funcionando.',
    semRedeSemAnterior:
      'Sem conexão e sem ranking guardado neste aparelho. Conecte-se à internet para tentar baixar.',
    recusadoSemAnterior:
      'O ranking desta loteria foi recusado (falha de conferência ou arquivo inválido) e não há versão anterior guardada.',
    semDezenas: 'O ranking desta loteria não traz dezenas.',
    perfilJanela: (perfil: string, janela: number) =>
      `${descreverPerfilJanela(perfil, janela)} (o do motor)`,
    intro:
      'Para cada dezena, a taxa com que a posição dela no índice saiu no passado, comparada à taxa que o acaso daria. A tabela está ordenada pela Posição A (1º = maior Nota A).',
    taxaAcaso: (taxa: string) =>
      `Taxa do acaso (K/N): ${taxa}. É a chance de qualquer dezena sair se tudo fosse acaso.`,
    tabela: (loteria: string, quantidade: number) =>
      `Ranking por taxa histórica da ${loteria}: ${quantidade} dezenas, ordenadas pela Posição A`,
    colunas: {
      dezena: 'Dezena',
      posicaoA: 'Posição A',
      notaA: 'Nota A',
      diferenca: 'Dif. do acaso',
      indice: 'No índice',
      posicaoB: 'Posição B',
      notaB: 'Nota B (experimental)',
    },
    legenda: {
      titulo: 'Como ler as colunas',
      posicaoA: 'Posição A: o lugar da dezena na ordem pela Nota A (1º = maior nota).',
      notaA:
        'Nota A (principal): a taxa histórica da posição do índice em que a dezena está, suavizada em direção ao acaso.',
      diferenca:
        'Dif. do acaso: Nota A menos a taxa do acaso. Positivo, a posição saiu mais que o acaso no passado; negativo, menos. Diferenças pequenas são o normal, e a maior parte delas é ruído.',
      indice: 'No índice: a posição da dezena no índice de força (a mesma da tela Força).',
      posicaoB: 'Posição B: o lugar da dezena na ordem pela Nota B.',
      notaB:
        'Nota B (experimental): soma de comparações com o acaso na posição e em 9 faixas de componente. Os componentes são correlacionados, então a Nota B conta a mesma informação mais de uma vez. Só compara dezenas deste mesmo ranking.',
      formato:
        'Notas mostradas com 4 casas decimais. As posições usam o valor completo do arquivo: notas iguais na tela (A ou B) podem ter posições diferentes.',
    },
    // PDF da tabela, para imprimir e guardar.
    pdf: {
      botao: 'Baixar PDF da tabela',
      baixado: (arquivo: string) => `PDF salvo: ${arquivo}.`,
      falhou: 'Não foi possível gerar o PDF neste aparelho.',
      titulo: (loteria: string) => `Taxa histórica · ${loteria}`,
      geradoEm: (data: string) => `Gerado em ${data}`,
      colunas: {
        dezena: 'Dezena',
        posicaoA: 'Pos. A',
        notaA: 'Nota A',
        diferenca: 'Dif. acaso',
        indice: 'No índice',
        posicaoB: 'Pos. B',
        notaB: 'Nota B (exp.)',
      },
      aviso:
        'A taxa histórica descreve o passado e não prevê o sorteio. Cada sorteio é independente.',
      pagina: (atual: number, total: number) => `Página ${atual} de ${total}`,
    },
    ordemAviso:
      'Esta tabela descreve o passado. Ela não indica que dezena tem mais chance no próximo concurso: o esperado de qualquer ranking feito com essas taxas é não superar o acaso.',
  },
  detalhe: {
    titulo: (dezena: number, posicao: number) => `Dezena ${dezena} · ${posicao}º lugar`,
    fechar: 'Fechar',
    indice: 'Índice de força',
    variacao: 'Em relação ao concurso anterior',
    evidencia: 'Evidência sobre o acaso',
    semEvidencia: 'Sem evidência calculada para esta dezena.',
    janela: (janela: number) =>
      janela === 0
        ? 'Janela dos componentes: histórico inteiro'
        : `Janela dos componentes: últimos ${janela} ${janela === 1 ? 'concurso' : 'concursos'}`,
    componentes: 'Componentes do índice',
    componentesIntro:
      'Os nove números abaixo, medidos na janela, são a base do índice. Eles descrevem o passado.',
    evidenciaNota:
      'A evidência mede o quanto os dados convencem, não o tamanho do desvio, e nunca prevê o sorteio.',
    semDados: 'sem dados na janela',
    nuncaSaiu: '-',
    // G-1 da dezena (7.8), quando o ranking_posicoes.json existe.
    g1: {
      titulo: 'G-1',
      lugar: 'Lugar no índice das posições',
      valor: (g1: number) => `${g1}º lugar`,
      variacao: 'Variação da dezena no G-1',
      nota: 'O G-1 é o lugar, no índice das posições, da posição que esta dezena ocupa na tabela de força. Descreve o passado e não prevê o sorteio.',
    },
  },
  // Avisos permanentes das telas. Ficam juntos para a revisão de linguagem (5.4)
  // e para o teste de termos proibidos; cada tela escolhe o seu, sem texto próprio.
  avisos: {
    naoPreveInicio:
      'Cada sorteio é independente: nenhuma dezena tem mais chance de sair por causa do histórico. Este app não prevê resultados.',
    naoPreveForca: 'O índice resume o passado de cada dezena. Ele não prevê o sorteio.',
    // Mesma tela quando o G-1 está na lista (7.8): o aviso passa a citá-lo.
    naoPreveForcaG1:
      'O índice e o G-1 resumem o passado de cada dezena e não preveem o sorteio. Cada sorteio é independente.',
    naoPreveDetalhe:
      'O índice descreve o passado desta dezena e não prevê o sorteio. Cada sorteio é independente.',
    naoPreveDetalheG1:
      'O índice e o G-1 descrevem o passado desta dezena e não preveem o sorteio. Cada sorteio é independente.',
    naoPreveHistorico:
      'O histórico mostra o que já foi sorteado. Ele não prevê o sorteio: cada concurso é independente dos anteriores.',
    naoPreveEstatisticas:
      'As estatísticas mostram o que já foi sorteado. Elas não preveem o sorteio: cada concurso é independente dos anteriores.',
    naoPreveEvidencia:
      'Agrupar as dezenas por evidência descreve o passado e não prevê o sorteio: nenhum grupo tem mais chance de sair.',
    naoPreveRanking:
      'O ranking por taxa histórica descreve o passado e não prevê o sorteio: cada concurso é independente, e o esperado de um ranking feito com essas taxas é não superar o acaso.',
    naoPreveConferir:
      'Conferir o passado não aumenta a chance de acertar. Cada sorteio é independente dos anteriores.',
    naoPreveFechamento:
      'A cobertura é combinatória: ela organiza as dezenas que você escolheu e não aumenta a chance de acertar o sorteio. Cada sorteio é independente dos anteriores.',
    // Telas de jogo (Entenda e Conferir jogo).
    jogoResponsavel: 'Jogue com responsabilidade. Apostas são para maiores de 18 anos.',
  },
  // Aba Conferir: troca entre as duas seções e tela Conferir jogo (6.2).
  conferir: {
    rotuloSecao: 'Seção',
    secaoJogo: 'Conferir jogo',
    secaoHistorico: 'Histórico',
    secaoJogos: 'Meus jogos',
    titulo: 'Conferir jogo',
    subtitulo: (loteria: string, minimo: number, maximo: number) =>
      minimo === maximo
        ? `${loteria} · escolha ${minimo} dezenas`
        : `${loteria} · escolha de ${minimo} a ${maximo} dezenas`,
    rotuloLoteria: 'Loteria',
    carregando: 'Carregando o histórico…',
    tentarDeNovo: 'Tentar de novo',
    semLoteria: 'Ainda sem dados desta loteria.',
    recusadoSemAnterior:
      'O histórico desta loteria foi recusado (falha de conferência) e não há versão anterior guardada.',
    volanteTitulo: 'Marque as dezenas do jogo',
    marcadas: (quantidade: number) =>
      `${quantidade} ${quantidade === 1 ? 'dezena marcada' : 'dezenas marcadas'}`,
    limpar: 'Limpar',
    rascunhoCarregado: 'Dezenas inseridas na tabela de força carregadas no volante.',
    limite: (maximo: number) => `Limite de ${maximo} dezenas por jogo. Desmarque uma para trocar.`,
    quantidade: {
      vazia: (minimo: number, maximo: number) =>
        `Marque de ${minimo} a ${maximo} dezenas no volante para ver este jogo nos concursos passados.`,
      faltam: (faltam: number, minimo: number) =>
        `Marque mais ${faltam} ${faltam === 1 ? 'dezena' : 'dezenas'} para conferir: o jogo precisa de pelo menos ${minimo}.`,
      excede: (sobram: number, maximo: number) =>
        `Desmarque ${sobram} ${sobram === 1 ? 'dezena' : 'dezenas'}: o jogo aceita no máximo ${maximo}.`,
    },
    // Salvar o jogo marcado no volante (6.3).
    salvar: {
      rotuloNome: 'Nome do jogo (opcional)',
      ajudaNome: (maximo: number) => `Até ${maximo} caracteres.`,
      botao: 'Salvar jogo',
      salvando: 'Salvando…',
      salvo: 'Jogo salvo em Meus jogos, neste aparelho.',
      verMeusJogos: 'Ver Meus jogos',
      duplicado: (nome: string | null) =>
        nome === null
          ? 'Este jogo já está salvo, sem nome.'
          : `Este jogo já está salvo, com o nome "${nome}".`,
      invalido: 'Este jogo não pode ser salvo: confira a quantidade de dezenas e o nome.',
      falhou: 'Não foi possível salvar o jogo.',
      cheio: (maximo: number, loteria: string) =>
        `Não foi possível salvar: Meus jogos já tem o máximo de ${milhares(maximo)} jogos da ${loteria}. Apague algum jogo salvo para abrir espaço.`,
      volatil:
        'Este navegador não está guardando jogos no aparelho: o jogo vale só até fechar o app. Use Exportar em Meus jogos para guardar uma cópia.',
      carregado: (nome: string | null) =>
        nome === null ? 'Jogo salvo carregado no volante.' : `Jogo "${nome}" carregado no volante.`,
    },
    resultado: {
      titulo: (total: number) =>
        total === 1
          ? 'Este jogo no único concurso'
          : `Este jogo em todos os ${total.toLocaleString('pt-BR')} concursos`,
      melhor: (acertos: number, concurso: number) =>
        `Melhor resultado: ${acertos} ${acertos === 1 ? 'acerto' : 'acertos'} (concurso ${concurso})`,
      melhorRepetido: (vezes: number) =>
        `Esse resultado ocorreu em ${vezes.toLocaleString('pt-BR')} concursos; o citado é o mais recente.`,
      etiquetaMelhor: 'melhor resultado',
      listaMelhor: 'Concursos com o melhor resultado',
      listaMelhorResumo: (mostrados: number, total: number) =>
        mostrados < total
          ? `Mostrando os ${mostrados} mais recentes, de ${total.toLocaleString('pt-BR')}.`
          : '',
      concursoItem: (concurso: number) => `Concurso ${concurso}`,
      semConcursos: 'Este histórico ainda não tem concursos para conferir.',
      faixas: 'Concursos por número de acertos',
      ultimo: (concurso: number, acertos: number) =>
        `No último concurso (${concurso}): ${acertos} ${acertos === 1 ? 'acerto' : 'acertos'}`,
      faixaSemConcursos: 'Nenhum concurso nesta faixa.',
      faixaMais: (restantes: number) => `e mais ${restantes.toLocaleString('pt-BR')}`,
      acertos: (acertos: number) => `${acertos} ${acertos === 1 ? 'acerto' : 'acertos'}`,
      concursos: (concursos: number) =>
        `${concursos.toLocaleString('pt-BR')} ${concursos === 1 ? 'concurso' : 'concursos'}`,
      nota: 'Mostra o que este jogo teria feito nos concursos já sorteados. É uma consulta ao passado.',
    },
    // Resumo de premiação dos jogos salvos contra o resultado atual (lista Meus jogos).
    premios: {
      titulo: (concurso: number) => `Jogos premiados no concurso ${concurso}`,
      total: (premiados: number, jogos: number) => {
        const n = (v: number): string => v.toLocaleString('pt-BR');
        if (premiados === 0) {
          return jogos === 1
            ? 'O jogo salvo não foi premiado.'
            : `Nenhum dos ${n(jogos)} jogos salvos foi premiado.`;
        }
        if (premiados === 1) {
          return jogos === 1
            ? 'O jogo salvo foi premiado.'
            : `1 dos ${n(jogos)} jogos salvos foi premiado.`;
        }
        return `${n(premiados)} dos ${n(jogos)} jogos salvos foram premiados.`;
      },
      faixas: 'Jogos premiados por número de acertos',
      jogos: (jogos: number) =>
        `${jogos.toLocaleString('pt-BR')} ${jogos === 1 ? 'jogo' : 'jogos'}`,
      nenhum: 'Nenhum jogo nesta faixa.',
      mais: (restantes: number) => `e mais ${restantes.toLocaleString('pt-BR')}`,
      nota: (minimo: number) =>
        `Confere todos os jogos salvos desta loteria só com o último concurso e conta como premiado o jogo com ${minimo} ou mais acertos. Os valores dos prêmios não são calculados.`,
    },
  },
  // Jogos salvos no aparelho (aba Conferir, 6.3).
  jogos: {
    titulo: 'Meus jogos',
    rotuloLoteria: 'Loteria',
    rotuloBackup: 'Backup dos jogos',
    localAviso: `Os jogos ficam só neste aparelho e neste navegador: não há conta nem nuvem. Meus jogos guarda ${TETOS_POR_LOTERIA}. Limpar os dados do navegador apaga os jogos. O backup é o arquivo gerado por Exportar; guarde-o onde quiser e use Importar para recuperar os jogos.`,
    volatil:
      'Não foi possível abrir o armazenamento deste navegador (ele pode estar indisponível, bloqueado ou em modo privado). Os jogos de agora valem só até fechar o app e os jogos já salvos antes podem não aparecer aqui. Use Exportar para guardar uma cópia.',
    carregando: 'Carregando seus jogos…',
    falhaListar:
      'Não foi possível ler os jogos salvos agora. A lista não é exibida e Exportar fica indisponível até a leitura funcionar. Tente de novo.',
    tentarDeNovo: 'Tentar ler de novo',
    apagarFalhou: 'Não foi possível apagar o jogo. Ele continua salvo.',
    desfazerFalhou: 'Não foi possível restaurar o jogo apagado.',
    vazio: (loteria: string) => `Nenhum jogo salvo na ${loteria}.`,
    vazioOrienta: 'Marque as dezenas em Conferir jogo e toque em Salvar jogo.',
    irParaConferir: 'Ir para Conferir jogo',
    lista: (loteria: string, quantidade: number) =>
      `Jogos salvos da ${loteria}: ${milhares(quantidade)} ${quantidade === 1 ? 'jogo' : 'jogos'}`,
    // Lista longa (até 10.000 jogos da Lotofácil): uma página por vez.
    paginacao: {
      rotulo: 'Páginas da lista de jogos',
      faixa: (de: number, ate: number, total: number) =>
        `Jogos ${milhares(de)} a ${milhares(ate)} de ${milhares(total)}`,
      posicao: (pagina: number, total: number) =>
        `página ${milhares(pagina)} de ${milhares(total)}`,
      primeira: 'Primeira',
      anterior: 'Anterior',
      proxima: 'Próxima',
      ultima: 'Última',
      irPara: 'Ir para a página',
      ir: 'Ir',
    },
    semNome: 'Jogo sem nome',
    resumo: (loteria: string, quantidade: number) =>
      `${loteria} · ${quantidade} ${quantidade === 1 ? 'dezena' : 'dezenas'}`,
    dezenasRotulo: 'Dezenas do jogo',
    salvoEm: (data: string) => `Salvo em ${data}`,
    melhor: (acertos: number, concurso: number) =>
      `Melhor resultado no histórico: ${acertos} ${acertos === 1 ? 'acerto' : 'acertos'} (concurso ${concurso})`,
    conferir: 'Conferir',
    renomear: 'Renomear',
    apagar: 'Apagar',
    // Nome acessível dos botões de cada jogo (o texto visível é curto).
    acaoDe: (acao: string, descricao: string) => `${acao}: ${descricao}`,
    campoNome: 'Nome do jogo',
    salvarNome: 'Salvar nome',
    cancelar: 'Cancelar',
    nomeAtualizado: 'Nome atualizado.',
    nomeInvalido: (maximo: number) => `O nome aceita até ${maximo} caracteres.`,
    renomearFalhou: 'Não foi possível trocar o nome: o jogo não está mais salvo.',
    confirmaTitulo: 'Apagar este jogo?',
    confirmaTexto: (descricao: string) =>
      `${descricao} será apagado deste aparelho. Se você não tem um arquivo exportado, não há outra cópia. Logo depois de apagar ainda dá para desfazer.`,
    confirmaApagar: 'Apagar jogo',
    apagado: 'Jogo apagado.',
    // Apagar todos os jogos da loteria (pedido de 2026-12-01). Sem desfazer: a confirmação mostra a
    // contagem e oferece "Exportar antes" (o arquivo exportado é o único jeito de recuperar).
    apagarTodos: 'Apagar todos os jogos desta loteria',
    apagarTodosAcao: (loteria: string, quantidade: number) =>
      `Apagar todos os jogos desta loteria: ${loteria}, ${milhares(quantidade)} ${quantidade === 1 ? 'jogo' : 'jogos'}`,
    apagarTodosTitulo: (loteria: string) => `Apagar todos os jogos da ${loteria}?`,
    apagarTodosTexto: (loteria: string, quantidade: number) =>
      quantidade === 1
        ? `1 jogo da ${loteria} será apagado deste aparelho. Os jogos das outras loterias não mudam.`
        : `${milhares(quantidade)} jogos da ${loteria} serão apagados deste aparelho. Os jogos das outras loterias não mudam.`,
    apagarTodosSemDesfazer:
      'Não dá para desfazer. Se você não tem um arquivo exportado, não há outra cópia.',
    exportarAntes: 'Exportar antes',
    exportarAntesNota:
      'Exportar antes baixa um arquivo com os jogos de todas as loterias, não só desta.',
    apagarTodosConfirma: (quantidade: number) =>
      `Apagar ${milhares(quantidade)} ${quantidade === 1 ? 'jogo' : 'jogos'}`,
    apagandoTodos: 'Apagando…',
    todosApagados: (loteria: string, quantidade: number) =>
      `${milhares(quantidade)} ${quantidade === 1 ? 'jogo apagado' : 'jogos apagados'} da ${loteria}.`,
    apagarTodosFalhou:
      'Não foi possível apagar os jogos desta loteria. A lista abaixo mostra o que continua salvo.',
    desfazer: 'Desfazer',
    desfeito: 'Jogo restaurado.',
    exportar: 'Exportar jogos',
    exportado: (quantidade: number, arquivo: string) =>
      `${quantidade} ${quantidade === 1 ? 'jogo exportado' : 'jogos exportados'} no arquivo ${arquivo}.`,
    nadaParaExportar: 'Ainda não há jogos para exportar.',
    exportarFalhou: 'Não foi possível baixar o arquivo.',
    importar: 'Importar jogos',
    importando: 'Importando…',
    resultadoImportacao: (
      entraram: number,
      ignorados: number,
      invalidos: number,
      foraDoTeto: number = 0,
    ) => {
      const partes = [`${entraram} ${entraram === 1 ? 'jogo importado' : 'jogos importados'}`];
      partes.push(
        `${ignorados} ${ignorados === 1 ? 'ignorado, pois já estava salvo' : 'ignorados, pois já estavam salvos'}`,
      );
      partes.push(`${invalidos} ${invalidos === 1 ? 'inválido' : 'inválidos'}`);
      if (foraDoTeto > 0) {
        partes.push(
          `${milhares(foraDoTeto)} ${foraDoTeto === 1 ? 'não coube' : 'não couberam'} no limite de jogos da loteria e ${foraDoTeto === 1 ? 'ficou' : 'ficaram'} de fora`,
        );
      }
      return `${partes.join('; ')}.`;
    },
    /** Detalha, por loteria, o que não coube na importação (a loteria já tem o máximo). */
    foraDoTetoDetalhe: (
      itens: readonly { loteria: string; quantidade: number; maximo: number }[],
    ) =>
      `Limite por loteria: ${itens
        .map(
          (i) =>
            `${i.loteria}, ${milhares(i.quantidade)} de fora (máximo de ${milhares(i.maximo)} jogos)`,
        )
        .join('; ')}. Os jogos que já estavam salvos foram mantidos.`,
    recusa: {
      grande: 'Arquivo grande demais para ser um backup de jogos. Nada foi importado.',
      malformado: 'O arquivo não é um JSON válido. Nada foi importado.',
      formato: 'O arquivo não é um backup de jogos deste app. Nada foi importado.',
      versao:
        'O arquivo é de uma versão mais nova do app e não pode ser lido aqui. Nada foi importado.',
      leitura: 'Não foi possível ler o arquivo. Nada foi importado.',
    },
  },
  // Conferência automática dos jogos salvos (6.4): Início e Meus jogos.
  novidade: {
    // Início.
    titulo: (loteria: string, concurso: number) =>
      `Concurso ${concurso} saiu: seus jogos salvos da ${loteria}`,
    resumo: (jogos: number, melhor: number) =>
      `${jogos} ${jogos === 1 ? 'jogo conferido' : 'jogos conferidos'}; melhor: ${melhor} ${melhor === 1 ? 'acerto' : 'acertos'}`,
    concursosNovos: (quantidade: number) =>
      `Conferidos contra ${quantidade} concursos novos, desde a última conferência.`,
    faixa: (jogos: number, minimo: number) =>
      `${jogos} ${jogos === 1 ? 'jogo' : 'jogos'} na faixa com prêmio (${minimo} ou mais acertos)`,
    pendente: (jogos: number) =>
      `${jogos} ${jogos === 1 ? 'jogo aguarda' : 'jogos aguardam'} o histórico de concursos para ser conferido. Ele é baixado quando houver rede, ou ao abrir Meus jogos.`,
    verJogos: 'Ver Meus jogos',
    premioNota:
      'O app só conta acertos: não calcula valor de prêmio. Confira o resultado oficial da Caixa.',
    // Meus jogos.
    selo: (concurso: number) => `Novo: concurso ${concurso}`,
    resultado: (concurso: number, acertos: number) =>
      `Concurso ${concurso}: ${acertos} ${acertos === 1 ? 'acerto' : 'acertos'}`,
    resultadosMais: (quantidade: number) =>
      `e mais ${quantidade} ${quantidade === 1 ? 'concurso anterior' : 'concursos anteriores'}`,
    melhorNovos: (acertos: number, concurso: number) =>
      `Melhor entre os novos: ${acertos} ${acertos === 1 ? 'acerto' : 'acertos'} (concurso ${concurso})`,
    naFaixa: (minimo: number) => `Faixa com prêmio: ${minimo} ou mais acertos nesta loteria`,
    jogoPendente: (concurso: number) =>
      `O concurso ${concurso} saiu, mas o histórico ainda não está neste aparelho para conferir. Ele é baixado quando houver rede.`,
    marcarVisto: 'Marcar como visto',
    marcado: 'Jogo marcado como visto.',
    marcarFalhou: 'Não foi possível marcar o jogo como visto.',
    listaResumo: (jogos: number) =>
      `${jogos} ${jogos === 1 ? 'jogo com concurso novo' : 'jogos com concurso novo'}. O destaque some quando você marca como visto.`,
  },
  entenda: {
    titulo: 'Entenda',
    destaque: {
      titulo: 'Este app não prevê sorteios',
      itens: [
        'Cada sorteio é independente dos anteriores.',
        'Nenhum número fica "devendo": uma dezena que não sai há muito tempo não tem mais chance de sair.',
        'Nenhum método, tabela ou índice aumenta a chance de acertar.',
      ],
      fecho: 'O app só organiza o que já aconteceu, para você consultar com clareza.',
    },
    indice: {
      titulo: 'O que é o índice de força',
      paragrafos: [
        'O índice de força resume, em um único número, como cada dezena se comportou nos concursos passados.',
        'Para cada dezena, o app junta nove medidas do histórico (veja abaixo), coloca todas na mesma escala e combina com pesos definidos num perfil. A dezena de maior índice fica em 1º lugar na tabela de força.',
        'A tabela é só uma forma de ordenar o passado. Ela não diz nada sobre o próximo sorteio.',
        'Nos testes feitos pelo projeto, o índice não superou o acaso no critério principal de avaliação.',
      ],
    },
    g1: {
      titulo: 'O que é o G-1',
      paragrafos: [
        'O G-1 aparece na lista da tabela de força, quando disponível, como um dado a mais. A posição de cada dezena na tabela de força é marcada nos concursos passados, e essas posições ganham um índice próprio; o G-1 é o lugar de cada posição nesse índice, e cada dezena mostra o G-1 da posição que ocupa agora.',
        'É uma descrição do passado: os sorteios são independentes, e a avaliação feita pelo projeto não encontrou vantagem sobre o acaso.',
      ],
    },
    componentes: {
      resumo: 'Ver as nove medidas do índice',
      intro:
        'Todas olham para o passado, dentro de uma janela de concursos. Quando uma medida não pode ser calculada na janela, a tela mostra "sem dados na janela", e nunca zero.',
    },
    evidencia: {
      titulo: 'O que é a evidência',
      paragrafos: [
        'A evidência diz o quanto os dados convencem de que uma dezena sai com chance diferente da esperada pelo acaso. Vem de um cálculo estatístico sobre o histórico inteiro da loteria.',
        'O grau, de muito fraca a muito forte, mede o quanto os dados convencem, e não o tamanho do desvio. Com muitos concursos, até um desvio minúsculo pode dar evidência forte.',
      ],
      direcoesTitulo: 'As duas direções',
      direcoes: {
        vies: 'Os dados sugerem que a chance da dezena é um pouco diferente da esperada pelo acaso.',
        acaso: 'Os dados favorecem que a dezena siga o acaso.',
      },
      direcoesNota:
        'Leia grau e direção juntos: "forte, viés" é bem diferente de "forte, acaso". Os dados têm um limite de quanta evidência podem dar a favor do acaso, então graus baixos nessa direção são esperados.',
      fecho:
        'Mesmo quando há evidência de viés, o desvio costuma ser minúsculo. Isso não permite prever o próximo sorteio.',
      grausResumo: 'Ver o significado de cada grau',
      grausIntro: 'Os cinco graus, do mais fraco ao mais forte, em cada direção.',
      direcaoRotulo: (direcao: string) => `Direção ${direcao}`,
    },
    leitura: {
      titulo: 'Como ler a tabela de força',
      itens: {
        posicao: {
          rotulo: 'Posição',
          texto:
            'O 1º lugar é a dezena de maior índice no concurso. A posição só compara as dezenas entre si.',
        },
        variacao: {
          rotulo: 'Variação',
          texto:
            'Quantas posições a dezena subiu ou caiu em relação à tabela do concurso anterior. Sem número: não há concurso anterior para comparar.',
        },
        indice: {
          rotulo: 'Índice',
          texto:
            'A nota que combina as nove medidas. Serve para ordenar as dezenas, não para medir chance.',
        },
        evidencia: {
          rotulo: 'Evidência',
          texto:
            'Grau e direção, como explicado acima. Responde se os dados convencem de um desvio do acaso.',
        },
      },
      exemploRotulo: 'Exemplo ilustrativo, não é dado real',
      exemploLeitura:
        'Neste exemplo, a dezena 7 está em 3º lugar, subiu 2 posições e tem evidência moderada de viés. Isso descreve o passado; não quer dizer que ela vá sair.',
    },
    fechamento: {
      titulo: 'O que é o fechamento',
      oQueE: {
        titulo: 'O que é',
        texto:
          'Na aba Fechamento, da Lotofácil, você escolhe de 16 a 21 dezenas, o universo. O app monta vários jogos de 15 dezenas, todos tirados desse universo, de um jeito que juntos cubram muitos dos resultados possíveis dentro dele.',
      },
      cobertura: {
        titulo: 'O que a cobertura quer dizer',
        paragrafos: [
          'Cobertura de 14, por exemplo, quer dizer: se as 15 dezenas sorteadas estiverem todas dentro do universo, pelo menos um dos jogos acerta 14 ou mais.',
          'É uma conta de combinações, não de probabilidade. O app confere essa conta sozinho, olhando todas as combinações de 15 dezenas do universo. O que aparece na tela como cobertura verificada é o que de fato se confirmou, e pode ser menor que a pedida, principalmente quando você usa regras que reduzem o conjunto.',
        ],
      },
      naoSignifica: {
        titulo: 'O que não quer dizer',
        paragrafos: [
          'O fechamento não aumenta a chance de acertar o sorteio e não é previsão. A cobertura só vale se as 15 dezenas sorteadas caírem todas dentro do universo, e isso o app não sabe dizer se vai acontecer.',
          'O número de jogos vem de um método aproximado. Não afirmamos que o conjunto seja o menor possível.',
        ],
      },
      regras: {
        titulo: 'Fixas, grupos e a regra Moldura e miolo',
        paragrafos: [
          'Dezenas fixas entram em todos os jogos. Grupo junto pede que as dezenas do grupo apareçam sempre juntas. Grupo limitado define um máximo de dezenas do grupo por jogo.',
          'A regra Moldura e miolo separa o volante em borda (16 dezenas, a moldura) e centro (9 dezenas, o miolo) e só aceita jogos com 9 ou 10 dezenas da moldura e 5 ou 6 do miolo. O percentual histórico mostrado na tela descreve quantos concursos passados teriam essa divisão; é um dado do passado.',
          'Toda regra tira jogos da lista, e por isso pode reduzir a cobertura. A tela mostra sempre a cobertura verificada.',
        ],
      },
      sugestao: {
        titulo: 'Sugestão pela Força',
        texto:
          'O botão de sugestão preenche o universo a partir da tabela de força. É só um ponto de partida: você pode editar tudo, e as dezenas fixas são mantidas. A tabela descreve o passado e não diz nada sobre o próximo sorteio.',
      },
      salvar: {
        titulo: 'Salvar, exportar e conferir',
        texto: `Dá para salvar os jogos em Meus jogos (${TETOS_POR_LOTERIA}), exportar a lista em um arquivo .txt e conferir o conjunto com o histórico de concursos. A conferência mostra o que teria acontecido no passado.`,
      },
    },
    dados: {
      titulo: 'De onde vêm os dados',
      resultadosRotulo: 'Resultados',
      resultadosValor: 'planilhas oficiais da Caixa',
      atualizadoRotulo: 'Atualizado em',
      semAtualizacao: 'ainda não atualizado',
      formatoRotulo: 'Formato dos dados',
      formatoValor: (versao: number) => `versão ${versao}`,
      appRotulo: 'Versão do app',
      appAtualizacaoRotulo: 'Atualização do app',
      appSemAtualizacao: 'nenhuma esperando',
      perfilIntro:
        'O perfil de pesos é a receita que combina as nove medidas no índice. O código do perfil identifica exatamente quais pesos geraram cada tabela.',
      ultimoConcurso: (concurso: number, data: string | null) =>
        data === null ? `${concurso}` : `${concurso} (${data})`,
      ultimoRotulo: 'Último concurso',
      semResultado: 'ainda sem dados',
      perfilRotulo: 'Perfil de pesos',
      janelaRotulo: 'Janela',
      janelaInteira: 'histórico inteiro',
      janela: (n: number) => `últimos ${n} ${n === 1 ? 'concurso' : 'concursos'}`,
      normalizacaoRotulo: 'Normalização',
      featureRotulo: 'Versão das medidas',
      codigoRotulo: 'Código do perfil',
      codigoCompleto: 'Código completo',
      tabelaAusente: 'tabela de força ainda não baixada',
    },
  },
  // Fechamento de jogos (Fase 9). Mensagens do núcleo (9.1), da execução (9.2) e da tela (9.3).
  // Decisão do usuário: o termo é sempre "cobertura", nunca "garantia" (a varredura de
  // linguagem proíbe a palavra e não tem exceção).
  // Decisão do usuário 2026-11-25 (grupos de dezenas): os seletores de fixas, grupo junto, grupo
  // limitado e da regra por faixa oferecem as 25 dezenas, estejam ou não no universo; as de fora
  // levam a marca em texto "fora". Grupo limitado e faixa: dezena de fora não conta. Grupo junto: vale
  // só com as dezenas de dentro (com menos de 2, não restringe nada, sem erro). Fixa de fora é
  // contraditória: ao marcá-la, entra no universo se houver vaga; se o universo mudar e a deixar de
  // fora, a tela avisa e bloqueia o cálculo. Mudar o universo não apaga dezenas dos grupos.
  fechamento: {
    tela: {
      titulo: 'Fechamento de jogos',
      subtitulo: 'Lotofácil · universo de 16 a 21 dezenas, jogos de 15',
      explicacao:
        'Escolha de 16 a 21 dezenas (o universo) e a cobertura mínima desejada. O app monta jogos de 15 dezenas e confere todos os sorteios possíveis dentro do universo: a cobertura verificada é a que de fato se confirmou.',
      metodo:
        'O número de jogos vem de um método aproximado. Não afirmamos que o conjunto seja o menor possível.',
      rotuloLoteria: 'Loteria',
      indisponivel: (loteria: string) =>
        `O fechamento só está disponível para a Lotofácil. ${loteria} ainda não é atendida.`,
      irParaLotofacil: 'Usar a Lotofácil',
      universo: {
        titulo: 'Universo',
        contador: (quantidade: number) =>
          `${quantidade} ${quantidade === 1 ? 'dezena' : 'dezenas'} no universo`,
        faltam: (faltam: number, minimo: number) =>
          `Marque mais ${faltam} ${faltam === 1 ? 'dezena' : 'dezenas'}: o universo precisa de pelo menos ${minimo}.`,
        vazio: (minimo: number, maximo: number) =>
          `Marque de ${minimo} a ${maximo} dezenas no volante.`,
        limite: (maximo: number) =>
          `Limite de ${maximo} dezenas no universo. Desmarque uma para trocar.`,
        limpar: 'Limpar universo',
      },
      cobertura: {
        titulo: 'Cobertura mínima desejada',
        rotuloGrupo: 'Cobertura mínima, em pontos',
        opcao: (pontos: number) => `${pontos} pontos`,
        ajuda: (pontos: number) =>
          `Pede que, em qualquer sorteio possível do universo, algum jogo acerte ${pontos} pontos ou mais. Quanto maior, mais jogos.`,
      },
      grupos: {
        titulo: 'Grupos (opcional)',
        ajuda:
          'Controlam como as dezenas aparecem nos jogos. Você pode montar os grupos com qualquer das 25 dezenas, antes ou depois de escolher o universo. Dezenas de fora do universo nunca entram em jogo algum: nos grupos elas não contam.',
        legendaFora: 'A marca "fora" indica uma dezena que não está no universo.',
        foraMarca: 'fora',
        dezenaForaRotulo: (dezena: number) => `Dezena ${dezena}, fora do universo`,
        foraNoRascunho: (fora: number) =>
          `${fora} ${fora === 1 ? 'está fora do universo e não conta' : 'estão fora do universo e não contam'}.`,
        // Situação de um grupo já criado frente ao universo atual.
        situacao: {
          limitadoParcial: (dentro: number, total: number) =>
            `${dentro} de ${total} dezenas do grupo estão no universo; só elas contam.`,
          limitadoNenhuma:
            'Nenhuma dezena do grupo está no universo: o grupo não restringe nada por enquanto.',
          juntoParcial: (dentro: number, total: number) =>
            `${dentro} de ${total} dezenas do grupo estão no universo; o grupo vale só com elas, e as de fora nunca entram em jogo.`,
          juntoPoucas: (dentro: number) =>
            `${dentro === 0 ? 'Nenhuma dezena' : 'Só 1 dezena'} do grupo está no universo: com menos de 2, o grupo não restringe nada por enquanto.`,
        },
        nenhum: 'Nenhum grupo.',
        remover: 'Remover',
        removerRotulo: (descricao: string) => `Remover: ${descricao}`,
        fixas: {
          titulo: 'Dezenas fixas',
          ajuda:
            'Entram em todos os jogos, então precisam estar no universo. Ao marcar uma dezena de fora, ela entra no universo se houver vaga.',
          rotuloSeletor: 'Dezenas fixas',
          resumo: (quantidade: number) =>
            `${quantidade} ${quantidade === 1 ? 'dezena fixa' : 'dezenas fixas'}`,
          semVaga: (dezena: number, maximo: number) =>
            `A dezena ${dezena} está fora do universo e o universo já tem ${maximo} dezenas. Desmarque uma dezena do universo para abrir vaga.`,
          foraDoUniverso: (dezenas: string) =>
            `Fixas fora do universo: ${dezenas}. Uma fixa precisa estar no universo: marque-a no volante do universo ou desmarque-a das fixas.`,
        },
        juntos: {
          titulo: 'Grupo junto',
          ajuda: 'As dezenas do grupo entram todas no mesmo jogo ou ficam todas de fora.',
          rotuloSeletor: 'Dezenas do novo grupo junto',
          adicionar: 'Adicionar grupo junto',
          descricao: (dezenas: string) => `Junto: ${dezenas}`,
        },
        limitados: {
          titulo: 'Grupo limitado',
          ajuda: 'Cada jogo pode ter, no máximo, uma quantidade das dezenas do grupo.',
          rotuloSeletor: 'Dezenas do novo grupo limitado',
          rotuloLimite: 'Máximo de dezenas do grupo em cada jogo',
          adicionar: 'Adicionar grupo limitado',
          descricao: (dezenas: string, maximo: number) =>
            `Limitado a ${maximo} por jogo: ${dezenas}`,
        },
        marcadasNoRascunho: (quantidade: number) =>
          `${quantidade} ${quantidade === 1 ? 'dezena marcada' : 'dezenas marcadas'} no grupo`,
        minimoJunto: 'Marque pelo menos 2 dezenas para formar um grupo junto.',
        minimoLimitado: 'Marque pelo menos 1 dezena para formar um grupo limitado.',
      },
      // Regra de exclusão por faixa, preset Moldura e miolo (9.7).
      regra: {
        titulo: 'Regra Moldura e miolo (opcional)',
        ajuda:
          'A moldura é a borda do volante (16 dezenas) e o miolo é o centro (9 dezenas). Com a regra ligada, só entram na lista os jogos cuja quantidade de dezenas da moldura está na faixa escolhida, então o conjunto já nasce menor. A cobertura verificada continua sendo a real, calculada sobre todos os sorteios possíveis do universo, e pode ficar menor que a pedida.',
        moldura: (dezenas: string) => `Moldura: ${dezenas}`,
        miolo: (dezenas: string) => `Miolo: ${dezenas}`,
        usar: 'Usar a regra Moldura e miolo',
        grupoFaixa: 'Faixa por jogo',
        rotuloMolduraMinimo: 'Moldura, mínimo por jogo',
        rotuloMolduraMaximo: 'Moldura, máximo por jogo',
        rotuloMioloMinimo: 'Miolo, mínimo por jogo',
        rotuloMioloMaximo: 'Miolo, máximo por jogo',
        espelho:
          'Um jogo tem 15 dezenas, todas da moldura ou do miolo: 9 da moldura são 6 do miolo. Os campos do miolo acompanham os da moldura.',
        descricao: (minimo: number, maximo: number, mioloMinimo: number, mioloMaximo: number) =>
          `Moldura de ${minimo} a ${maximo} dezenas por jogo (miolo de ${mioloMinimo} a ${mioloMaximo})`,
        resumoUniverso: (minimo: number, maximo: number) =>
          minimo === maximo
            ? `Neste universo, cada jogo terá exatamente ${minimo} dezenas da moldura.`
            : `Neste universo, cada jogo terá de ${minimo} a ${maximo} dezenas da moldura.`,
        semEfeito: 'Neste universo a faixa não exclui nenhum jogo.',
        inviavel: (detalhe: string) => `Atenção: ${detalhe}. Calcular vai recusar esta escolha.`,
        historico: {
          titulo: 'Nos concursos passados',
          percentual: (porcento: string, dentro: number, total: number) =>
            `Em ${porcento}% dos concursos já sorteados (${dentro.toLocaleString('pt-BR')} de ${total.toLocaleString('pt-BR')}), a moldura teve dezenas dentro desta faixa. Isto descreve o passado e não indica o que sai no próximo sorteio.`,
          semHistorico:
            'O histórico dos concursos ainda não está guardado neste aparelho, então o percentual dos concursos passados não aparece. A regra funciona do mesmo jeito.',
          baixar: 'Baixar o histórico',
          baixando: 'Baixando o histórico…',
          falhou: 'Não foi possível baixar o histórico agora. A regra funciona do mesmo jeito.',
        },
      },
      // Sugestão pela Força (9.4): só usa a tabela_geral; sem ela a tela segue manual.
      sugestao: {
        titulo: 'Sugestão pela Força',
        explicacao:
          'Marca no volante as dezenas mais bem posicionadas na tabela de Força e propõe grupos a partir da evidência de cada dezena. É só um ponto de partida: você pode mudar tudo depois.',
        naoPreve:
          'A sugestão descreve o passado das dezenas. A cobertura não aumenta a chance de acertar o sorteio, e nenhuma dezena tem mais chance de sair por estar no topo da tabela.',
        rotuloQuantidade: 'Quantas dezenas sugerir',
        opcaoQuantidade: (quantidade: number) => `${quantidade} dezenas`,
        botao: (quantidade: number) => `Sugerir ${quantidade} dezenas pela Força`,
        substitui:
          'A sugestão troca o universo marcado agora, mas mantém as fixas: elas entram no universo e as melhores da tabela completam o resto. Os grupos ficam como estão: as dezenas que ficarem fora do universo não contam.',
        carregando: 'Carregando a tabela de Força…',
        indisponivel:
          'A tabela de Força não está disponível agora, então a sugestão fica indisponível. O fechamento continua funcionando com as dezenas que você marcar no volante.',
        tentarDeNovo: 'Tentar de novo',
        aplicada: (quantidade: number, concurso: number) =>
          `${quantidade} dezenas marcadas pela posição na tabela de Força (próximo concurso ${concurso}). Edite à vontade.`,
        aplicadaComFixas: (
          quantidade: number,
          sugeridas: number,
          mantidas: number,
          concurso: number,
        ) =>
          `${quantidade} dezenas: ${sugeridas} ${sugeridas === 1 ? 'sugerida' : 'sugeridas'} pela Força e ${mantidas} ${mantidas === 1 ? 'mantida' : 'mantidas'} por ${mantidas === 1 ? 'ser fixa' : 'serem fixas'} (próximo concurso ${concurso}). Edite à vontade.`,
        fixasExcedem: (fixas: number, quantidade: number) =>
          `Você marcou ${fixas} fixas, mais que as ${quantidade} dezenas pedidas, então o universo não foi alterado. Aumente a quantidade de dezenas ou remova fixas para sugerir pela Força.`,
        grupos: {
          titulo: 'Grupos de evidência no universo',
          ajuda:
            'Cada grupo reúne dezenas do universo com o mesmo grau e a mesma direção de evidência (as de Estatísticas, em Por evidência). Descreve o passado. O máximo sugerido para o grupo limitado é a parcela que o grupo teria, em média, num jogo de 15 dezenas do universo, arredondada para cima. Grupos podem reduzir a cobertura: o resultado mostra a cobertura verificada.',
          nenhum: 'Nenhum grupo de evidência tem 2 ou mais dezenas dentro do universo atual.',
          item: (rotulo: string, dezenas: string) => `${rotulo}: ${dezenas}`,
          usarJunto: 'Usar como grupo junto',
          usarLimitado: (maximo: number) => `Usar como grupo limitado (máx. ${maximo})`,
          jaJunto: 'Já é grupo junto',
          jaLimitado: 'Já é grupo limitado',
          rotuloAcao: (acao: string, rotulo: string) => `${acao}: ${rotulo}`,
        },
      },
      calcular: 'Calcular',
      calculando: 'Calculando…',
      calcularBloqueado: 'Complete o universo para calcular.',
      calcularBloqueadoFixas: 'Resolva as fixas fora do universo para calcular.',
      erroPedido: 'Não foi possível calcular com esta escolha',
      resultado: {
        titulo: 'Resultado',
        jogos: (quantidade: number) =>
          `${quantidade.toLocaleString('pt-BR')} ${quantidade === 1 ? 'jogo' : 'jogos'}`,
        pedida: (pontos: number) => `Cobertura pedida: ${pontos} pontos`,
        verificada: (pontos: number) => `Cobertura verificada: ${pontos} pontos`,
        verificadaNenhuma: 'Cobertura verificada: nenhuma (menos de 11 pontos)',
        igual: 'Igual à pedida',
        reduzida: 'Menor que a pedida',
        acima: 'Maior que a pedida',
        detalheVerificada: (pontos: number, sorteios: number) =>
          `Em todos os ${sorteios.toLocaleString('pt-BR')} sorteios possíveis do universo, algum jogo acerta ${pontos} pontos ou mais.`,
        detalheNenhuma: (pior: number, sorteios: number) =>
          `Entre os ${sorteios.toLocaleString('pt-BR')} sorteios possíveis do universo, o pior caso deixa o melhor jogo com ${pior} pontos.`,
        regraAplicada: (descricao: string) => `Regra aplicada antes de gerar: ${descricao}.`,
        listaTitulo: 'Jogos',
        jogoItem: (indice: number) => `Jogo ${indice}`,
        mostrando: (mostrados: number, total: number) =>
          total === 1
            ? 'Mostrando o único jogo.'
            : `Mostrando ${mostrados.toLocaleString('pt-BR')} de ${total.toLocaleString('pt-BR')} jogos.`,
        mostrarMais: 'Mostrar mais jogos',
      },
    },
    // Saída (9.5): salvar em Meus jogos, exportar como texto e conferir contra o histórico.
    saida: {
      titulo: 'Usar estes jogos',
      nomeJogo: (data: string, indice: number) => `Fechamento ${data} #${indice}`,
      salvar: {
        titulo: 'Salvar em Meus jogos',
        ajuda: (maximo: number) =>
          `Os jogos ficam só neste aparelho. Meus jogos guarda até ${milhares(maximo)} jogos da Lotofácil e ${milhares(MAXIMO_JOGOS_OUTRAS_LOTERIAS)} de cada outra loteria. Cada jogo ganha o nome "Fechamento", a data e o número dele na lista.`,
        botao: (quantidade: number) =>
          `Salvar ${quantidade.toLocaleString('pt-BR')} ${quantidade === 1 ? 'jogo' : 'jogos'} em Meus jogos`,
        verificando: 'Conferindo o espaço em Meus jogos…',
        resumo: (novos: number, jaSalvos: number, depois: number, maximo: number) =>
          `Serão salvos ${novos.toLocaleString('pt-BR')} ${novos === 1 ? 'jogo novo' : 'jogos novos'}${
            jaSalvos > 0
              ? ` (${jaSalvos.toLocaleString('pt-BR')} já ${jaSalvos === 1 ? 'estava' : 'estavam'} em Meus jogos e ${jaSalvos === 1 ? 'será pulado' : 'serão pulados'})`
              : ''
          }. Meus jogos passará a ter ${depois.toLocaleString('pt-BR')} de ${maximo.toLocaleString('pt-BR')} jogos da Lotofácil.`,
        nenhumNovo: (total: number) =>
          total === 1
            ? 'Este jogo já está salvo em Meus jogos. Nada a gravar.'
            : `Todos os ${total.toLocaleString('pt-BR')} jogos já estão salvos em Meus jogos. Nada a gravar.`,
        naoCabe: (novos: number, guardados: number, maximo: number, cabem: number) =>
          `Não cabem todos: Meus jogos aceita no máximo ${maximo.toLocaleString('pt-BR')} jogos da Lotofácil e já tem ${guardados.toLocaleString('pt-BR')}. Há ${novos.toLocaleString('pt-BR')} jogos novos e só cabem ${cabem.toLocaleString('pt-BR')}. Nada foi gravado.`,
        orientaApagar:
          'Apague jogos em Meus jogos para liberar espaço, ou salve só os primeiros que cabem.',
        confirmar: 'Confirmar e salvar',
        soOsQueCabem: (cabem: number) => `Salvar só os primeiros ${cabem.toLocaleString('pt-BR')}`,
        cancelar: 'Cancelar',
        salvando: 'Salvando…',
        salvo: (gravados: number, primeiro: string, ultimo: string) =>
          `${gravados.toLocaleString('pt-BR')} ${gravados === 1 ? 'jogo salvo' : 'jogos salvos'} em Meus jogos, de "${primeiro}" a "${ultimo}".`,
        salvoParcial: (sobraram: number) =>
          `${sobraram.toLocaleString('pt-BR')} ${sobraram === 1 ? 'jogo não coube e ficou' : 'jogos não couberam e ficaram'} de fora.`,
        mudouEspaco:
          'O espaço em Meus jogos mudou e os jogos não couberam. Nada foi gravado. Toque em Salvar para conferir de novo.',
        falhou: 'Não foi possível salvar os jogos. Nada foi gravado.',
        verMeusJogos: 'Ver Meus jogos',
      },
      exportar: {
        titulo: 'Exportar como texto',
        ajuda:
          'Um arquivo .txt com uma linha por jogo, dezenas com 2 dígitos, e um cabeçalho com o universo e a cobertura verificada.',
        botao: 'Exportar como texto (.txt)',
        baixado: (nome: string, jogos: number) =>
          `Arquivo ${nome} baixado, com ${jogos.toLocaleString('pt-BR')} ${jogos === 1 ? 'jogo' : 'jogos'}.`,
        falhou: 'Não foi possível baixar o arquivo neste navegador.',
      },
      // Linhas do cabeçalho do .txt (cada uma sai precedida de "# ").
      arquivo: {
        titulo: 'Fechamento de jogos - Lotofácil',
        geradoEm: (data: string) => `Gerado em ${data}`,
        universo: (quantidade: number, dezenas: string) =>
          `Universo (${quantidade} dezenas): ${dezenas}`,
        jogos: (quantidade: number) => `Jogos de 15 dezenas: ${quantidade}`,
        regra: (descricao: string) => `regra: ${descricao}`,
        aviso:
          'A cobertura é combinatória: organiza as dezenas escolhidas e não aumenta a chance de acertar o sorteio.',
      },
      conferir: {
        titulo: 'Conferir contra o histórico',
        ajuda:
          'Confere cada jogo nos concursos já sorteados, do mesmo jeito que Conferir jogo. É uma consulta ao passado e não diz nada sobre o próximo sorteio.',
        botao: 'Conferir contra o histórico',
        carregando: 'Carregando o histórico…',
        conferindo: (feitos: number, total: number) =>
          `Conferindo os jogos: ${feitos.toLocaleString('pt-BR')} de ${total.toLocaleString('pt-BR')}`,
        falhou: 'Não foi possível conferir agora. Tente de novo.',
        tituloResultado: (concursos: number) =>
          concursos === 1
            ? 'Este conjunto no único concurso'
            : `Este conjunto em todos os ${concursos.toLocaleString('pt-BR')} concursos`,
        melhor: (acertos: number, jogos: number) =>
          `Melhor resultado do conjunto: ${acertos} ${acertos === 1 ? 'acerto' : 'acertos'}, em ${jogos.toLocaleString('pt-BR')} ${jogos === 1 ? 'jogo' : 'jogos'}.`,
        rotuloFaixas: 'Jogos por melhor resultado no histórico',
        faixa: (acertos: number, jogos: number) =>
          `${acertos} ${acertos === 1 ? 'acerto' : 'acertos'}: ${jogos.toLocaleString('pt-BR')} ${jogos === 1 ? 'jogo' : 'jogos'}`,
        nota: 'Mostra o que estes jogos teriam feito nos concursos já sorteados. Cada jogo foi conferido sozinho, e o melhor resultado de cada um aparece na lista abaixo.',
      },
    },
    erros: {
      universo: (minimo: number, maximo: number) =>
        `O universo precisa ter de ${minimo} a ${maximo} dezenas diferentes, entre 1 e 25.`,
      cobertura: (minimo: number, maximo: number) =>
        `A cobertura mínima precisa ser um número inteiro de ${minimo} a ${maximo} pontos.`,
      restricao: (detalhe: string) => `Restrição inválida: ${detalhe}.`,
      contraditorias: (detalhe: string) => `As restrições se contradizem: ${detalhe}.`,
      jogo: (detalhe: string) => `Jogo inválido: ${detalhe}.`,
    },
    detalhes: {
      foraDoUniverso: (dezena: number) => `a dezena ${dezena} não está no universo`,
      fixasRepetidas: 'há dezenas repetidas nas fixas',
      fixasDemais: (quantas: number) => `${quantas} dezenas fixas não cabem em um jogo de 15`,
      grupoPequeno: 'um grupo junto precisa de pelo menos 2 dezenas diferentes',
      grupoVazio: 'um grupo limitado precisa de pelo menos 1 dezena',
      limiteInvalido: 'o limite do grupo deve ser um inteiro de 0 em diante',
      fixasNoLimitado: (fixas: number, limite: number) =>
        `${fixas} dezenas fixas estão em um grupo limitado a ${limite}`,
      nenhumJogoValido: 'nenhum jogo de 15 dezenas do universo cumpre todas as restrições',
      faixaGrupoInvalido: 'a regra por faixa precisa de dezenas diferentes, entre 1 e 25',
      faixaLimiteInvalido: 'o mínimo e o máximo da faixa devem ser inteiros de 0 em diante',
      faixaMinMaior: (minimo: number, maximo: number) =>
        `o mínimo (${minimo}) é maior que o máximo (${maximo}) da faixa`,
      faixaSemDezenas: (minimo: number) =>
        `nenhuma dezena do grupo está no universo, mas a faixa pede pelo menos ${minimo} por jogo`,
      faixaImpossivel: (
        minimo: number,
        maximo: number,
        noUniverso: number,
        fora: number,
        possivelMinimo: number,
        possivelMaximo: number,
      ) =>
        `a faixa de ${minimo} a ${maximo} dezenas do grupo não cabe no universo: ele tem ${noUniverso} dezenas do grupo e ${fora} de fora, e um jogo tem 15, então cada jogo tem de ${possivelMinimo} a ${possivelMaximo} do grupo`,
      faixaJogoFora: (quantos: number) => `${quantos} jogos gerados ficaram fora da faixa do grupo`,
      jogoTamanho: 'precisa ter 15 dezenas diferentes',
    },
    avisos: {
      coberturaReduzida: (pedida: number, usada: number) =>
        `Com essas restrições não foi possível cobrir ${pedida} pontos em todos os sorteios do universo; o conjunto foi gerado para ${usada}.`,
      semCobertura:
        'Com essas restrições o conjunto não cobre nem 11 pontos em todos os sorteios do universo.',
    },
    execucao: {
      etapas: {
        preparando: 'Preparando os jogos possíveis',
        restricoes: 'Aplicando as restrições',
        selecionando: 'Escolhendo os jogos',
        reduzindo: 'Retirando jogos repetidos',
        verificando: 'Conferindo todos os sorteios possíveis',
      },
      // `percentual` é inteiro de 0 a 100; o avanço é aproximado, não uma previsão de tempo.
      progresso: (etapa: string, percentual: number, jogos: number) =>
        `${etapa}: ${percentual}% (${jogos} jogos até agora)`,
      cancelar: 'Cancelar',
      cancelando: 'Cancelando...',
      cancelado: 'Cálculo cancelado. Nada foi alterado.',
      tetoTempo: (segundos: number) =>
        `O cálculo passou de ${segundos} segundos e foi interrompido. Nenhum resultado foi gerado: escolha um universo menor ou uma cobertura mais alta e tente de novo.`,
      tetoJogos: (jogos: number) =>
        `O conjunto passou de ${jogos} jogos e o cálculo foi interrompido. Nenhum resultado foi gerado: escolha um universo menor ou uma cobertura mais alta e tente de novo.`,
      falhou: 'Não foi possível calcular neste aparelho. Tente de novo.',
    },
  },
  instalar: {
    titulo: 'Instalar o app',
    descricao:
      'Coloque o app na tela inicial: ele abre em tela cheia e mostra os últimos dados salvos, mesmo sem internet.',
    botao: 'Instalar app',
    dispensar: 'Agora não',
    dispensarRotulo: 'Dispensar o aviso de instalação',
    ios: 'No iPhone ou iPad, toque em Compartilhar e depois em Adicionar à Tela de Início.',
    instalado: 'O app já está instalado neste aparelho.',
    instaladoAgora: 'App instalado. Procure o ícone na tela inicial.',
    recusado: 'Instalação cancelada. Você pode instalar depois pelo menu do navegador.',
    semOferta:
      'Este navegador não ofereceu a instalação agora. Se o navegador oferecer, procure no menu a opção Instalar app ou Adicionar à tela inicial.',
  },
  tema: {
    // `atual` é o rótulo da preferência em uso.
    alternar: (atual: string) => `Tema: ${atual}. Toque para trocar.`,
    automatico: 'automático (segue o aparelho)',
    claro: 'claro',
    escuro: 'escuro',
  },
  aviso: {
    informativo: 'Aviso',
    erro: 'Erro',
  },
  bola: {
    dezena: (numero: number) => `Dezena ${numero}`,
    estados: {
      neutra: '',
      sorteada: 'sorteada',
      destaque: 'em destaque',
      selecionada: 'selecionada',
    },
  },
  volante: {
    // Rótulo do grupo de dezenas de uma loteria.
    grupo: (loteria: string) => `Volante da ${loteria}`,
    dezenaNaFaixa: (numero: number, posicao: number, faixa: number, faixas: number) =>
      `Dezena ${numero}, posição ${posicao}, faixa ${faixa} de ${faixas}`,
    dezenaSemPosicao: (numero: number) => `Dezena ${numero}, sem posição`,
    emDestaque: 'em destaque',
    legenda: 'Faixas de posição no ranking',
    faixa: (faixa: number, de: number, ate: number) => `Faixa ${faixa}: posições ${de} a ${ate}`,
    faixaCurta: (faixa: number) => `Faixa ${faixa}`,
    // Célula do volante da Força: abre o detalhe da dezena.
    celula: (numero: number, posicao: number) => `Dezena ${numero}, ${posicao}º lugar`,
    posicaoCurta: (posicao: number) => `${posicao}º`,
  },
  ranking: {
    posicao: (posicao: number) => `${posicao}º lugar`,
    indice: 'Índice',
    evidencia: 'Evidência',
    semEvidencia: 'sem evidência calculada',
    subiu: (n: number) => `subiu ${n} ${n === 1 ? 'posição' : 'posições'}`,
    caiu: (n: number) => `caiu ${n} ${n === 1 ? 'posição' : 'posições'}`,
    igual: 'manteve a posição',
    semVariacao: 'sem concurso anterior para comparar',
    inserir: 'Inserir',
    inserida: 'Inserida',
    paraODezena: (dezena: string) => `dezena ${dezena} no jogo`,
  },
} as const;

// Rótulos dos identificadores enumerados do contrato v1 ("Valores enumerados").
// O tipo Record exige uma entrada por valor conhecido: valor novo no contrato
// quebra o `npm run check` e o teste até receber um rótulo.
export const rotulosEvidenciaGrau: Readonly<Record<GrauEvidencia, string>> = {
  muito_fraca: 'Muito fraca',
  fraca: 'Fraca',
  moderada: 'Moderada',
  forte: 'Forte',
  muito_forte: 'Muito forte',
};

export const rotulosEvidenciaDirecao: Readonly<Record<DirecaoEvidencia, string>> = {
  vies: 'viés',
  acaso: 'acaso',
};

export const rotulosNormalizacao: Readonly<Record<Normalizacao, string>> = {
  zscore: 'Padronização (z-score)',
  minmax: 'Escala de 0 a 1 (mínimo e máximo)',
};

// Frase de cada grau x direção (5 x 2). "Viés" e "acaso" sozinhos não bastam para
// quem lê: a frase diz o que a evidência significa, sem sugerir previsão. Um
// teste exige as 10 frases, sem termos de previsão.
export const frasesEvidencia: Readonly<
  Record<GrauEvidencia, Readonly<Record<DirecaoEvidencia, string>>>
> = {
  muito_fraca: {
    vies: 'Evidência muito fraca de que esta dezena foge do acaso. Os dados quase não permitem concluir nada.',
    acaso:
      'Nada indica que esta dezena fuja do acaso. Isso não prova que ela siga o acaso: só quer dizer que os dados não mostram desvio.',
  },
  fraca: {
    vies: 'Evidência fraca de que esta dezena foge do acaso. É pouco para concluir; o desvio, se existir, é pequeno.',
    acaso:
      'Os dados favorecem, de leve, que esta dezena siga o acaso. Nada indica que ela fuja dele.',
  },
  moderada: {
    vies: 'Evidência moderada de que a chance desta dezena seja um pouco diferente da esperada pelo acaso. O desvio pode ser minúsculo.',
    acaso: 'Os dados favorecem que esta dezena siga o acaso. Nada indica que ela fuja dele.',
  },
  forte: {
    vies: 'Evidência forte de que a chance desta dezena seja um pouco diferente da esperada pelo acaso. Isso não quer dizer que ela vá sair: o desvio pode ser minúsculo.',
    acaso: 'Os dados favorecem fortemente que esta dezena siga o acaso.',
  },
  muito_forte: {
    vies: 'Evidência muito forte de que a chance desta dezena seja um pouco diferente da esperada pelo acaso. Mesmo assim o desvio pode ser minúsculo, e isso não é previsão.',
    acaso: 'Os dados favorecem muito fortemente que esta dezena siga o acaso.',
  },
};

export const fraseEvidencia = (grau: GrauEvidencia, direcao: DirecaoEvidencia): string =>
  frasesEvidencia[grau][direcao];

export interface TextoComponente {
  readonly rotulo: string;
  readonly explicacao: string;
  /** Por que o valor pode faltar (só nos componentes que aceitam `null`). */
  readonly motivoSemDados?: string;
  /** Valor com unidade ("1 vez", "11 concursos"). */
  readonly formatar: (valor: number) => string;
}

const numero = (n: number): string => new Intl.NumberFormat('pt-BR').format(n);
const vezes = (n: number): string => `${numero(n)} ${n === 1 ? 'vez' : 'vezes'}`;
const concursos = (n: number): string => `${numero(n)} ${n === 1 ? 'concurso' : 'concursos'}`;

// Um texto por componente do contrato; o tipo Record exige os 9.
export const textosComponentes: Readonly<Record<ChaveComponente, TextoComponente>> = {
  frequencia: {
    rotulo: 'Frequência na janela',
    explicacao:
      'Quantas vezes a dezena saiu nos concursos da janela. Zero é um valor real: ela não saiu.',
    formatar: vezes,
  },
  maiorEspaco: {
    rotulo: 'Maior espaço sem sair',
    explicacao:
      'O maior número de concursos que ficaram sem a dezena entre duas aparições seguidas, dentro da janela.',
    motivoSemDados: 'Precisa de pelo menos 2 aparições na janela.',
    formatar: concursos,
  },
  maiorEspacoOcorrencias: {
    rotulo: 'Vezes do maior espaço',
    explicacao: 'Quantas vezes esse maior espaço aconteceu na janela.',
    motivoSemDados: 'Depende do maior espaço, que não existe na janela.',
    formatar: vezes,
  },
  menorEspaco: {
    rotulo: 'Menor espaço sem sair',
    explicacao:
      'O menor número de concursos que ficaram sem a dezena entre duas aparições seguidas. Zero quer dizer que ela saiu em concursos seguidos.',
    motivoSemDados: 'Precisa de pelo menos 2 aparições na janela.',
    formatar: concursos,
  },
  menorEspacoOcorrencias: {
    rotulo: 'Vezes do menor espaço',
    explicacao: 'Quantas vezes esse menor espaço aconteceu na janela.',
    motivoSemDados: 'Depende do menor espaço, que não existe na janela.',
    formatar: vezes,
  },
  somaVariacoes: {
    rotulo: 'Oscilação dos espaços',
    explicacao:
      'Soma das diferenças entre espaços seguidos. Quanto maior, mais irregular é o ritmo em que a dezena aparece.',
    motivoSemDados: 'Precisa de pelo menos 3 aparições na janela.',
    formatar: numero,
  },
  espacoFinal: {
    rotulo: 'Concursos desde a última vez',
    explicacao:
      'Quantos concursos se passaram desde a última vez que a dezena saiu. Este número não se limita à janela e pode ser maior que ela.',
    motivoSemDados: 'A dezena nunca saiu.',
    formatar: concursos,
  },
  repeticoesTotal: {
    rotulo: 'Repetições em concursos seguidos',
    explicacao: 'Quantas vezes a dezena saiu em dois concursos seguidos, dentro da janela.',
    formatar: vezes,
  },
  repeticaoAtual: {
    rotulo: 'Sequência atual',
    explicacao:
      'Quantos concursos seguidos a dezena vem saindo, contando para trás a partir do último sorteado. Zero quer dizer que ela não saiu no último.',
    formatar: concursos,
  },
};

export const rotuloEvidenciaGrau = (grau: GrauEvidencia): string => rotulosEvidenciaGrau[grau];
export const rotuloEvidenciaDirecao = (direcao: DirecaoEvidencia): string =>
  rotulosEvidenciaDirecao[direcao];
export const rotuloNormalizacao = (normalizacao: Normalizacao): string =>
  rotulosNormalizacao[normalizacao];

export type IdAba = keyof typeof textos.abas;

export const idsAbas = Object.keys(textos.abas) as IdAba[];
