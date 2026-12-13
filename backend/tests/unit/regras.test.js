/**
 * Testes unitários das regras de negócio (sem base de dados).
 */
const { calcularValoresPropina } = require('../../services/carteira');
const { valorPorExtenso } = require('../../services/recibo');
const { validarSenha, validarDadosPessoais } = require('../../services/validacao');

afterAll(() => require('../../config/database').end());

describe('Multa de 15% da propina', () => {
  const propina = {
    valor: '45000.00',
    multa: '0.00',
    status: 'pendente',
    tem_multa: 0,
    data_vencimento: new Date(2026, 0, 10) // 10/01/2026
  };

  test('antes do vencimento não há multa', () => {
    const r = calcularValoresPropina(propina, new Date(2026, 0, 5));
    expect(r.multaC).toBe(0);
    expect(r.totalC).toBe(4500000);
    expect(r.status).toBe('pendente');
  });

  test('no próprio dia do vencimento ainda não há multa', () => {
    const r = calcularValoresPropina(propina, new Date(2026, 0, 10, 23, 59));
    expect(r.multaC).toBe(0);
  });

  test('depois do vencimento aplica 15% e passa a atrasada', () => {
    const r = calcularValoresPropina(propina, new Date(2026, 0, 11));
    expect(r.multaC).toBe(675000); // 6 750,00 Kz em cêntimos
    expect(r.totalC).toBe(5175000); // 51 750,00 Kz
    expect(r.status).toBe('atrasado');
    expect(r.tem_multa).toBe(1);
  });

  test('propina já paga não ganha multa nova', () => {
    const r = calcularValoresPropina({ ...propina, status: 'pago' }, new Date(2027, 0, 1));
    expect(r.multaC).toBe(0);
    expect(r.status).toBe('pago');
  });

  test('valores com cêntimos são calculados sem erros de arredondamento', () => {
    const r = calcularValoresPropina({ ...propina, valor: '0.10' }, new Date(2026, 0, 11));
    expect(r.valorC + r.multaC).toBe(r.totalC);
    expect(r.totalC).toBe(12); // 0,10 + 0,015 -> 0,12 (arredondado ao cêntimo)
  });
});

describe('Valor por extenso no recibo', () => {
  test.each([
    [1, 'Um kwanza'],
    [100, 'Cem kwanzas'],
    [101, 'Cento e um kwanzas'],
    [1250, 'Mil duzentos e cinquenta kwanzas'],
    [45000, 'Quarenta e cinco mil kwanzas'],
    [51750, 'Cinquenta e um mil setecentos e cinquenta kwanzas'],
    [103500, 'Cento e três mil e quinhentos kwanzas'],
    [1000000, 'Um milhão de kwanzas'],
    [2500000, 'Dois milhões e quinhentos mil kwanzas'],
    [45000.25, 'Quarenta e cinco mil kwanzas e vinte e cinco cêntimos'],
    [0.01, 'Um cêntimo']
  ])('%p → %s', (valor, esperado) => {
    expect(valorPorExtenso(valor)).toBe(esperado);
  });
});

describe('Regras da senha', () => {
  test('aceita 8+ caracteres com letras e números', () => {
    expect(validarSenha('Maria2026')).toBeNull();
  });
  test.each([
    ['curta1', 'pelo menos 8'],
    ['somenteletras', 'letras e números'],
    ['12345678', 'letras e números']
  ])('recusa "%s"', (senha, mensagem) => {
    expect(validarSenha(senha)).toMatch(mensagem);
  });
});

describe('Validação dos dados pessoais', () => {
  const base = { nome: 'Maria Santos', email: 'maria@aluno.ispeka.ao', telefone: '923 456 789', periodo: 'noite' };

  test('dados correctos passam e são normalizados', () => {
    const { erros, dados } = validarDadosPessoais({ ...base, nome: '  Maria   Santos ', email: 'MARIA@Aluno.ISPEKA.ao' });
    expect(erros).toEqual({});
    expect(dados.nome).toBe('Maria Santos');
    expect(dados.email).toBe('maria@aluno.ispeka.ao');
  });

  test('o período é obrigatório e tem de ser válido', () => {
    expect(validarDadosPessoais({ ...base, periodo: '' }).erros.periodo).toBeDefined();
    expect(validarDadosPessoais({ ...base, periodo: 'madrugada' }).erros.periodo).toBeDefined();
  });

  test('recusa e-mail e telefone inválidos', () => {
    const { erros } = validarDadosPessoais({ ...base, email: 'nao-e-email', telefone: 'abc' });
    expect(erros.email).toBeDefined();
    expect(erros.telefone).toBeDefined();
  });
});
