import { describe, expect, it } from 'vitest';
import {
  EXIBICAO_PADRAO,
  LOTERIA_PADRAO,
  dezenaDoHash,
  exibicaoDoHash,
  ROTA_PADRAO,
  ROTAS,
  SECOES_CONFERIR,
  ehSlug,
  hashDaEvidencia,
  janelaDoHash,
  hashDaForca,
  hashDaRota,
  hashDaSecaoConferir,
  hashDaSecaoEstatisticas,
  hashDoRankingTaxa,
  hashDasEstatisticas,
  hashDoFechamento,
  hashDoHistorico,
  hashDoJogo,
  hashDosJogos,
  loteriaDoHash,
  rotaDoHash,
  secaoConferirDoHash,
  secaoEstatisticasDoHash,
} from './rotas';
import { idsAbas } from './textos';

describe('rotas por hash', () => {
  it('cada aba tem a sua rota e ida e volta é identidade', () => {
    expect(idsAbas.map(hashDaRota)).toEqual([
      '#/inicio',
      '#/forca',
      '#/conferir',
      '#/estatisticas',
      '#/fechamento',
    ]);
    for (const id of idsAbas) expect(rotaDoHash(hashDaRota(id))).toBe(id);
  });

  it('a Entenda é rota, mas não é aba da barra', () => {
    expect((idsAbas as readonly string[]).includes('entenda')).toBe(false);
    expect(hashDaRota('entenda')).toBe('#/entenda');
    expect(rotaDoHash('#/entenda')).toBe('entenda');
    expect(ROTAS).toEqual([...idsAbas, 'entenda']);
  });

  it('vazio, "#", "#/" e desconhecido caem no padrão (#/inicio)', () => {
    expect(ROTA_PADRAO).toBe('inicio');
    for (const h of ['', '#', '#/', '#/nada', '#forca', '#/forca/extra', '#catalogo', '/forca']) {
      expect(rotaDoHash(h)).toBe('inicio');
    }
  });

  it('tolera barra final e parâmetros', () => {
    expect(rotaDoHash('#/forca/')).toBe('forca');
    expect(rotaDoHash('#/entenda?x=1')).toBe('entenda');
    expect(rotaDoHash('#/conferir#ancora')).toBe('conferir');
  });

  it('a rota é minúscula', () => {
    expect(rotaDoHash('#/Forca')).toBe('inicio');
  });
});

describe('loteria na URL da Força', () => {
  it('padrão é a Lotofácil', () => {
    expect(LOTERIA_PADRAO).toBe('lotofacil');
  });

  it('ida e volta para as 3 loterias; a rota continua sendo a Força', () => {
    for (const slug of ['lotofacil', 'megasena', 'quina'] as const) {
      expect(loteriaDoHash(hashDaForca(slug))).toBe(slug);
      expect(rotaDoHash(hashDaForca(slug))).toBe('forca');
    }
    expect(hashDaForca('quina')).toBe('#/forca?loteria=quina');
  });

  it('ausente, vazio, desconhecido ou fora de maiúsculas/minúsculas vira null', () => {
    for (const h of [
      '',
      '#/forca',
      '#/forca?',
      '#/forca?loteria=',
      '#/forca?loteria=timemania',
      '#/forca?loteria=Quina',
      '#/forca?loteria=quinaa',
    ]) {
      expect(loteriaDoHash(h)).toBeNull();
    }
  });

  it('tolera outros parâmetros e âncora', () => {
    expect(loteriaDoHash('#/forca?x=1&loteria=megasena')).toBe('megasena');
    expect(loteriaDoHash('#/forca?loteria=quina&x=1')).toBe('quina');
    expect(loteriaDoHash('#/forca?loteria=quina#topo')).toBe('quina');
  });

  it('ehSlug só aceita os três slugs', () => {
    expect(ehSlug('quina')).toBe(true);
    expect(ehSlug('QUINA')).toBe(false);
    expect(ehSlug(null)).toBe(false);
    expect(ehSlug(undefined)).toBe(false);
  });
});

describe('forma de exibição e dezena na URL da Força', () => {
  it('padrão é a lista; visao aceita só lista e volante', () => {
    expect(EXIBICAO_PADRAO).toBe('lista');
    expect(exibicaoDoHash('#/forca?loteria=quina&visao=volante')).toBe('volante');
    expect(exibicaoDoHash('#/forca?visao=lista&loteria=quina')).toBe('lista');
    for (const h of [
      '',
      '#/forca',
      '#/forca?visao=',
      '#/forca?visao=Volante',
      '#/forca?visao=grade',
    ]) {
      expect(exibicaoDoHash(h)).toBeNull();
    }
  });

  it('dezena: inteiro positivo; ausente, zero, negativo, texto ou longo demais = null', () => {
    expect(dezenaDoHash('#/forca?loteria=quina&visao=volante&dezena=20')).toBe(20);
    expect(dezenaDoHash('#/forca?dezena=7&loteria=quina')).toBe(7);
    expect(dezenaDoHash('#/forca?dezena=80#topo')).toBe(80);
    for (const h of [
      '',
      '#/forca?dezena=',
      '#/forca?dezena=0',
      '#/forca?dezena=-3',
      '#/forca?dezena=abc',
      '#/forca?dezena=2x',
      '#/forca?dezena=1234',
      '#/forca?dezena=1.5',
    ]) {
      expect(dezenaDoHash(h)).toBeNull();
    }
  });

  it('hashDaForca monta loteria, visao e dezena nessa ordem e a ida e volta é identidade', () => {
    expect(hashDaForca('quina', { visao: 'volante', dezena: 20 })).toBe(
      '#/forca?loteria=quina&visao=volante&dezena=20',
    );
    expect(hashDaForca('megasena', { visao: 'lista' })).toBe(
      '#/forca?loteria=megasena&visao=lista',
    );
    expect(hashDaForca('lotofacil', { visao: 'lista', dezena: null })).toBe(
      '#/forca?loteria=lotofacil&visao=lista',
    );
    const h = hashDaForca('quina', { visao: 'volante', dezena: 20 });
    expect(rotaDoHash(h)).toBe('forca');
    expect(loteriaDoHash(h)).toBe('quina');
    expect(exibicaoDoHash(h)).toBe('volante');
    expect(dezenaDoHash(h)).toBe(20);
  });

  it('hashDoJogo e hashDoHistorico levam à aba Conferir, cada um à sua seção, com a loteria', () => {
    expect(hashDoJogo('quina')).toBe('#/conferir?loteria=quina');
    expect(hashDoHistorico('quina')).toBe('#/conferir?loteria=quina&secao=historico');
    for (const h of [hashDoJogo('megasena'), hashDoHistorico('megasena')]) {
      expect(rotaDoHash(h)).toBe('conferir');
      expect(loteriaDoHash(h)).toBe('megasena');
    }
    expect(secaoConferirDoHash(hashDoJogo('quina'))).toBe('jogo');
    expect(secaoConferirDoHash(hashDoHistorico('quina'))).toBe('historico');
    expect(hashDaSecaoConferir('historico', 'quina')).toBe(hashDoHistorico('quina'));
    expect(hashDaSecaoConferir('jogo', 'quina')).toBe(hashDoJogo('quina'));
  });

  it('Meus jogos: #/conferir?loteria=quina&secao=jogos', () => {
    expect(hashDosJogos('quina')).toBe('#/conferir?loteria=quina&secao=jogos');
    expect(rotaDoHash(hashDosJogos('megasena'))).toBe('conferir');
    expect(loteriaDoHash(hashDosJogos('megasena'))).toBe('megasena');
    expect(secaoConferirDoHash(hashDosJogos('quina'))).toBe('jogos');
    expect(hashDaSecaoConferir('jogos', 'lotofacil')).toBe(hashDosJogos('lotofacil'));
  });

  it('Fechamento é aba própria: #/fechamento?loteria=lotofacil', () => {
    expect(hashDoFechamento('lotofacil')).toBe('#/fechamento?loteria=lotofacil');
    expect(rotaDoHash(hashDoFechamento('quina'))).toBe('fechamento');
    expect(loteriaDoHash(hashDoFechamento('quina'))).toBe('quina');
  });

  it('o antigo #/conferir?...&secao=fechamento cai em Conferir jogo (sem erro)', () => {
    const antigo = '#/conferir?loteria=quina&secao=fechamento';
    expect(rotaDoHash(antigo)).toBe('conferir');
    expect(secaoConferirDoHash(antigo)).toBe('jogo');
    expect(loteriaDoHash(antigo)).toBe('quina');
    expect((SECOES_CONFERIR as readonly string[]).includes('fechamento')).toBe(false);
  });

  it('secaoConferirDoHash: ausente ou inválida cai em Conferir jogo', () => {
    expect(secaoConferirDoHash('')).toBe('jogo');
    expect(secaoConferirDoHash('#/conferir')).toBe('jogo');
    expect(secaoConferirDoHash('#/conferir?secao=xyz')).toBe('jogo');
    expect(secaoConferirDoHash('#/conferir?secao=historico&loteria=quina')).toBe('historico');
  });
});

describe('seções das Estatísticas (7.4)', () => {
  it('Taxa histórica: hash da seção e leitura de volta', () => {
    expect(hashDoRankingTaxa('quina')).toBe('#/estatisticas?loteria=quina&secao=ranking');
    expect(hashDoRankingTaxa('quina', 100)).toBe(
      '#/estatisticas?loteria=quina&secao=ranking&janela=100',
    );
    expect(hashDaSecaoEstatisticas('ranking', 'megasena', 10)).toBe(
      '#/estatisticas?loteria=megasena&secao=ranking&janela=10',
    );
    expect(secaoEstatisticasDoHash(hashDoRankingTaxa('quina'))).toBe('ranking');
  });

  it('secaoEstatisticasDoHash: URLs antigas, ausente ou inválida caem em Frequência e atraso', () => {
    expect(secaoEstatisticasDoHash('')).toBe('frequencia');
    expect(secaoEstatisticasDoHash('#/estatisticas')).toBe('frequencia');
    expect(secaoEstatisticasDoHash('#/estatisticas?loteria=quina&janela=10')).toBe('frequencia');
    expect(secaoEstatisticasDoHash('#/estatisticas?secao=xyz')).toBe('frequencia');
    expect(secaoEstatisticasDoHash('#/estatisticas?secao=frequencia')).toBe('frequencia');
    expect(secaoEstatisticasDoHash('#/estatisticas?loteria=quina&secao=evidencia')).toBe(
      'evidencia',
    );
    expect(secaoEstatisticasDoHash('#/estatisticas?secao=evidencia&loteria=quina')).toBe(
      'evidencia',
    );
  });

  it('hashDaEvidencia: sem janela; com &dezena= só quando informada', () => {
    expect(hashDaEvidencia('quina')).toBe('#/estatisticas?loteria=quina&secao=evidencia');
    expect(hashDaEvidencia('quina', 20)).toBe(
      '#/estatisticas?loteria=quina&secao=evidencia&dezena=20',
    );
    expect(rotaDoHash(hashDaEvidencia('megasena'))).toBe('estatisticas');
    expect(loteriaDoHash(hashDaEvidencia('megasena'))).toBe('megasena');
    expect(secaoEstatisticasDoHash(hashDaEvidencia('quina'))).toBe('evidencia');
    expect(dezenaDoHash(hashDaEvidencia('quina', 20))).toBe(20);
  });

  it('hashDaSecaoEstatisticas: a frequência mantém o formato antigo com a janela', () => {
    expect(hashDaSecaoEstatisticas('frequencia', 'quina', 100)).toBe(
      hashDasEstatisticas('quina', 100),
    );
    expect(hashDasEstatisticas('quina', 100)).toBe('#/estatisticas?loteria=quina&janela=100');
    // A evidência ignora a janela, mas a carrega na URL (ida e volta preserva a escolha).
    expect(hashDaSecaoEstatisticas('evidencia', 'quina', 100)).toBe(
      '#/estatisticas?loteria=quina&secao=evidencia&janela=100',
    );
    expect(hashDaEvidencia('quina', 20, 'total')).toBe(
      '#/estatisticas?loteria=quina&secao=evidencia&janela=total&dezena=20',
    );
    expect(janelaDoHash(hashDaSecaoEstatisticas('evidencia', 'quina', 10))).toBe(10);
    expect(dezenaDoHash(hashDaEvidencia('quina', 20, 10))).toBe(20);
  });
});
