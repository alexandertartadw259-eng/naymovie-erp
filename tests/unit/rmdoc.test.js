import { describe, test, expect } from 'vitest';
import { linhasRM, obsRM, dataCurta } from '../../app/src/domain/rmdoc.js';

describe('lista da RM (modelo 2026-12-23)', () => {
  const kitOf = d => d == 'VORTEX 8' ? [['BANDOOR VORTEX 8', 1], ['SNAPBAG VORTEX 8', 1]] : null;

  test('ordem alfabética, nomes iguais somam, linhas vazias somem', () => {
    const r = linhasRM([{ q: 2, d: 'TRIPE LUVA E PINO' }, { q: 4, d: 'ADAPTADOR XLR 3M X 5F' }, { q: 1, d: '' }, { q: 3, d: 'tripe luva e pino ' }]);
    expect(r).toEqual([{ q: 4, d: 'ADAPTADOR XLR 3M X 5F' }, { q: 5, d: 'TRIPE LUVA E PINO' }]);
  });

  test('acessórios dos kits entram como linhas normais e somam com o que já está na lista', () => {
    const r = linhasRM([{ q: 10, d: 'VORTEX 8' }, { q: 2, d: 'BANDOOR VORTEX 8' }], { acc: true, kitOf });
    expect(r).toEqual([{ q: 12, d: 'BANDOOR VORTEX 8' }, { q: 10, d: 'SNAPBAG VORTEX 8' }, { q: 10, d: 'VORTEX 8' }]);
  });

  test('sem a caixinha de acessórios, o kit sai sozinho', () => {
    expect(linhasRM([{ q: 10, d: 'VORTEX 8' }], { acc: false, kitOf })).toEqual([{ q: 10, d: 'VORTEX 8' }]);
  });

  test('acentos e números na ordem certa', () => {
    const r = linhasRM([{ q: 1, d: 'CAÇAPA PIAL 10M' }, { q: 1, d: 'CABO 2/0 25M' }, { q: 1, d: 'CAIXA PLASTICA' }, { q: 1, d: 'CABO 16MM 25M' }]).map(x => x.d);
    expect(r).toEqual(['CABO 2/0 25M', 'CABO 16MM 25M', 'CAÇAPA PIAL 10M', 'CAIXA PLASTICA']);
  });
});

describe('observações da RM', () => {
  test('datas com ano curto', () => {
    expect(dataCurta('2026-12-19')).toBe('19/12/26');
    expect(dataCurta('')).toBe('');
  });

  test('blocos: datas, texto livre e Acompanha os equipamentos', () => {
    const B = obsRM({ car: '2026-12-19', dev: '2026-12-24', obs: 'LEVAR ESCADA\n\n', acomp: '01 KIT DE DEMONSTRAÇÃO\n 20 SOFTBOX \n' });
    expect(B).toEqual([
      ['CARREGAMENTO: 19/12/26'], ['DEVOLUÇÃO: 24/12/26'], ['LEVAR ESCADA'],
      ['ACOMPANHA OS EQUIPAMENTOS:'], ['01 KIT DE DEMONSTRAÇÃO', '20 SOFTBOX'],
    ]);
  });

  test('sem nada, sem blocos', () => {
    expect(obsRM({})).toEqual([]);
  });
});
