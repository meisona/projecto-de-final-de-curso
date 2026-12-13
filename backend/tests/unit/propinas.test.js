/**
 * Regras do ano lectivo (Outubro a Julho) e do plano de propinas.
 */
const { anoLectivoDe, mesesDoAnoLectivo, planoDePropinas, nomeAnoLectivo } = require('../../services/propinas');

const d = (ano, mes, dia) => new Date(ano, mes - 1, dia);

describe('Ano lectivo', () => {
  test.each([
    [d(2026, 10, 1), 2026],
    [d(2026, 12, 13), 2026],
    [d(2027, 1, 5), 2026],
    [d(2027, 7, 31), 2026],
    [d(2027, 8, 15), 2027], // férias: já conta o ano lectivo que vai começar
    [d(2027, 9, 30), 2027]
  ])('%s pertence ao ano lectivo que começa em %i', (data, ano) => {
    expect(anoLectivoDe(data)).toBe(ano);
  });

  test('tem 10 meses, de Outubro a Julho do ano seguinte', () => {
    const meses = mesesDoAnoLectivo(2026);
    expect(meses).toHaveLength(10);
    expect(meses[0]).toEqual({ mes: 10, ano: 2026 });
    expect(meses[2]).toEqual({ mes: 12, ano: 2026 });
    expect(meses[3]).toEqual({ mes: 1, ano: 2027 });
    expect(meses[9]).toEqual({ mes: 7, ano: 2027 });
    expect(nomeAnoLectivo(2026)).toBe('2026/2027');
  });
});

describe('Plano de propinas', () => {
  test('ano inteiro: vence ao dia 10 de cada mês', () => {
    const plano = planoDePropinas({ anoInicio: 2026, hoje: d(2026, 9, 1) });
    expect(plano).toHaveLength(10);
    expect(plano[0]).toEqual({ mes: 10, ano: 2026, descricao: 'Propina Outubro 2026', vencimento: '2026-10-10' });
    expect(plano[9].vencimento).toBe('2027-07-10');
  });

  test('registado depois do dia 10: a propina do mês tem 10 dias de prazo (não nasce com multa)', () => {
    const plano = planoDePropinas({ anoInicio: 2026, desde: 12, hoje: d(2026, 12, 13) });
    expect(plano).toHaveLength(8); // Dezembro a Julho
    expect(plano[0]).toMatchObject({ mes: 12, ano: 2026, vencimento: '2026-12-23' });
    expect(plano[1]).toMatchObject({ mes: 1, ano: 2027, vencimento: '2027-01-10' });
  });

  test('registado antes do dia 10: mantém o dia 10', () => {
    const plano = planoDePropinas({ anoInicio: 2026, desde: 12, hoje: d(2026, 12, 5) });
    expect(plano[0].vencimento).toBe('2026-12-10');
  });

  test('dia de vencimento maior do que o mês: usa o último dia (Fevereiro)', () => {
    const plano = planoDePropinas({ anoInicio: 2027, desde: 2, ate: 2, dia: 31, hoje: d(2027, 9, 1) });
    expect(plano[0].vencimento).toBe('2028-02-29'); // 2028 é bissexto
  });

  test('meses fora do ano lectivo ou por ordem errada → erro', () => {
    expect(() => planoDePropinas({ anoInicio: 2026, desde: 8 })).toThrow(/Outubro e Julho/);
    expect(() => planoDePropinas({ anoInicio: 2026, desde: 3, ate: 11 })).toThrow(/depois do mês inicial/);
  });
});
