/**
 * Carteira digital: carregamentos, pagamento de propinas, multa,
 * regras de segurança e concorrência (pedidos em simultâneo).
 */
const { api, pool, repor, criarAluno, criarPropina, carregar, auth, tokenTesouraria } = require('../helpers');

beforeAll(repor);
afterAll(() => pool.end());

const saldo = async (token) => (await api().get('/api/carteira').set(auth(token))).body.saldo;
const pagar = (token, propina_ids) => api().post('/api/carteira/pagar').set(auth(token)).send({ propina_ids });

/** O saldo guardado tem de ser igual a créditos − débitos (conferência da tesouraria). */
const conferir = async (alunoId) => {
  const [[r]] = await pool.query(
    `SELECT c.saldo,
            COALESCE(SUM(CASE WHEN m.tipo = 'credito' THEN m.valor ELSE -m.valor END), 0) AS calculado
     FROM carteiras c LEFT JOIN movimentos_carteira m ON m.carteira_id = c.id
     WHERE c.aluno_id = ? GROUP BY c.id, c.saldo`,
    [alunoId]
  );
  expect(Number(r.saldo)).toBeCloseTo(Number(r.calculado), 2);
};

describe('Carregamento da carteira', () => {
  let aluno;
  beforeAll(async () => {
    aluno = await criarAluno();
  });

  test('a carteira começa com saldo 0', async () => {
    expect(await saldo(aluno.token)).toBe(0);
  });

  test.each([
    [50, 'abaixo do mínimo'],
    [6000000, 'acima do máximo'],
    [100.555, 'mais de 2 casas decimais'],
    ['abc', 'não é um número'],
    [-100, 'negativo']
  ])('recusa o valor %p (%s)', async (valor) => {
    const res = await carregar(aluno.token, valor);
    expect(res.status).toBe(400);
  });

  test('só aceita Multicaixa Express', async () => {
    for (const metodo of ['bitcoin', 'transferencia', 'deposito', 'express']) {
      const res = await carregar(aluno.token, 1000, metodo);
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/Multicaixa Express/);
    }
  });

  test.each([
    ['sem telemóvel', undefined],
    ['vazio', ''],
    ['8 algarismos', '92345678'],
    ['10 algarismos', '9234567890'],
    ['não começa por 9', '823456789'],
    ['com letras', '92345678a']
  ])('pede o telemóvel do Express (%s)', async (_, telefone) => {
    const res = await api()
      .post('/api/carteira/carregar')
      .set(auth(aluno.token))
      .send({ valor: 1000, metodo: 'multicaixa', telefone });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/telemóvel associado ao Multicaixa Express/);
  });


  test('carrega e regista o movimento com o saldo antes e depois', async () => {
    const res = await carregar(aluno.token, 100000.1);
    expect(res.status).toBe(201);
    expect(res.body.saldo_anterior).toBe(0);
    expect(res.body.saldo_atual).toBe(100000.1);
    expect(res.body.referencia).toMatch(/^CAR-\d{8}-[0-9A-F]{8}$/);
    await conferir(aluno.alunoId);
  });

  test.each([
    ['923 456 789', '923456789'],
    ['+244 923-456-789', '923456789'],
    ['00244912345678', '912345678'],
    ['999000111', '999000111']
  ])('aceita o telemóvel "%s" e guarda-o só para auditoria (não é mostrado)', async (telefone, guardado) => {
    const res = await api().post('/api/carteira/carregar').set(auth(aluno.token)).send({ valor: 500, telefone });
    expect(res.status).toBe(201);
    expect(res.body.metodo).toBe('multicaixa');
    expect(JSON.stringify(res.body)).not.toContain(guardado.slice(3));
    const [[mov]] = await pool.query('SELECT metodo, telefone, descricao FROM movimentos_carteira WHERE referencia = ?', [
      res.body.referencia
    ]);
    expect(mov).toMatchObject({ metodo: 'multicaixa', telefone: guardado });
    expect(mov.descricao).toBe('Carregamento via Multicaixa Express');

    // Nem o extracto do estudante nem a tesouraria recebem o número
    const extracto = await api().get('/api/carteira/movimentos?limit=100').set(auth(aluno.token));
    expect(JSON.stringify(extracto.body)).not.toContain(guardado.slice(3));
    const tes = await tokenTesouraria();
    const movs = await api().get('/api/tesouraria/movimentos?limit=200').set(auth(tes));
    expect(movs.status).toBe(200);
    expect(JSON.stringify(movs.body)).not.toContain(guardado.slice(3));
  });

  test('10 carregamentos em simultâneo: o saldo fica exacto', async () => {
    const antes = await saldo(aluno.token);
    const respostas = await Promise.all(Array.from({ length: 10 }, () => carregar(aluno.token, 100.01)));
    expect(respostas.every((r) => r.status === 201)).toBe(true);
    expect(await saldo(aluno.token)).toBeCloseTo(antes + 1000.1, 2);
    await conferir(aluno.alunoId);
  });
});

describe('Pagamento de propinas com a carteira', () => {
  let aluno;
  beforeAll(async () => {
    aluno = await criarAluno();
  });

  test('saldo insuficiente: recusa e diz quanto falta', async () => {
    const p = await criarPropina(aluno.alunoId, { valor: 45000, mes: 1 });
    const res = await pagar(aluno.token, [p]);
    expect(res.status).toBe(400);
    expect(res.body.codigo).toBe('SALDO_INSUFICIENTE');
    expect(res.body.em_falta).toBe(45000);
  });

  test('paga várias propinas num só lote (tudo ou nada)', async () => {
    await carregar(aluno.token, 200000);
    const p2 = await criarPropina(aluno.alunoId, { valor: 45000, mes: 2 });
    const p3 = await criarPropina(aluno.alunoId, { valor: 45000, mes: 3 });

    const res = await pagar(aluno.token, [p2, p3]);
    expect(res.status).toBe(201);
    expect(res.body.quantidade).toBe(2);
    expect(res.body.total_debitado).toBe(90000);
    expect(res.body.lote).toMatch(/^LOT-/);

    const [linhas] = await pool.query('SELECT status FROM propinas WHERE id IN (?)', [[p2, p3]]);
    expect(linhas.every((l) => l.status === 'pago')).toBe(true);
    await conferir(aluno.alunoId);
  });

  test('se uma propina do lote falhar, nenhuma é paga', async () => {
    const valida = await criarPropina(aluno.alunoId, { mes: 4 });
    const saldoAntes = await saldo(aluno.token);
    const res = await pagar(aluno.token, [valida, 999999]);
    expect(res.status).toBe(404);
    expect(await saldo(aluno.token)).toBe(saldoAntes);
    const [[p]] = await pool.query('SELECT status FROM propinas WHERE id = ?', [valida]);
    expect(p.status).toBe('pendente');
  });

  test('propina vencida é paga com a multa de 15%', async () => {
    const vencida = await criarPropina(aluno.alunoId, { valor: 10000, vencimento: '2020-01-10', mes: 5, ano: 2020 });
    const res = await pagar(aluno.token, [vencida]);
    expect(res.status).toBe(201);
    expect(res.body.pagamentos[0].multa).toBe(1500);
    expect(res.body.total_debitado).toBe(11500);
  });

  test('não paga uma propina já paga', async () => {
    const p = await criarPropina(aluno.alunoId, { valor: 1000, mes: 6 });
    expect((await pagar(aluno.token, [p])).status).toBe(201);
    const res = await pagar(aluno.token, [p]);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch('Já paga');
  });

  test('não paga uma propina desactivada pela administração', async () => {
    const p = await criarPropina(aluno.alunoId, { valor: 1000, mes: 7, ativo: 0 });
    const res = await pagar(aluno.token, [p]);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch('não disponível');
  });

  test('não paga propinas de outro aluno', async () => {
    const outro = await criarAluno();
    const doOutro = await criarPropina(outro.alunoId, { valor: 1000 });
    const res = await pagar(aluno.token, [doOutro]);
    expect(res.status).toBe(404);
    const [[p]] = await pool.query('SELECT status FROM propinas WHERE id = ?', [doOutro]);
    expect(p.status).toBe('pendente');
  });

  test('o endpoint antigo /pagamentos/pagar também debita da carteira', async () => {
    const p = await criarPropina(aluno.alunoId, { valor: 2000, mes: 8 });
    const antes = await saldo(aluno.token);
    const res = await api().post('/api/pagamentos/pagar').set(auth(aluno.token)).send({ propina_id: p });
    expect(res.status).toBe(200);
    expect(await saldo(aluno.token)).toBeCloseTo(antes - 2000, 2);
  });

  test('o saldo nunca fica negativo nem diferente do extracto', async () => {
    expect(await saldo(aluno.token)).toBeGreaterThanOrEqual(0);
    await conferir(aluno.alunoId);
  });
});

describe('Concorrência: o mesmo dinheiro não é gasto duas vezes', () => {
  test('dois pagamentos iguais em simultâneo: só um passa', async () => {
    const aluno = await criarAluno();
    await carregar(aluno.token, 100000);
    const p = await criarPropina(aluno.alunoId, { valor: 60000 });

    const [a, b] = await Promise.all([pagar(aluno.token, [p]), pagar(aluno.token, [p])]);
    expect([a.status, b.status].sort()).toEqual([201, 400]);

    const [pagamentos] = await pool.query('SELECT id FROM pagamentos WHERE propina_id = ?', [p]);
    expect(pagamentos).toHaveLength(1);
    expect(await saldo(aluno.token)).toBe(40000);
    await conferir(aluno.alunoId);
  });

  test('duas propinas diferentes ao mesmo tempo com saldo só para uma: só uma passa', async () => {
    const aluno = await criarAluno();
    await carregar(aluno.token, 50000);
    const p1 = await criarPropina(aluno.alunoId, { valor: 40000, mes: 1 });
    const p2 = await criarPropina(aluno.alunoId, { valor: 40000, mes: 2 });

    const respostas = await Promise.all([pagar(aluno.token, [p1]), pagar(aluno.token, [p2])]);
    expect(respostas.filter((r) => r.status === 201)).toHaveLength(1);
    expect(respostas.filter((r) => r.body.codigo === 'SALDO_INSUFICIENTE')).toHaveLength(1);
    expect(await saldo(aluno.token)).toBe(10000);
    await conferir(aluno.alunoId);
  });
});

describe('Extracto do estudante', () => {
  test('paginado e do mais recente para o mais antigo', async () => {
    const aluno = await criarAluno();
    for (let i = 1; i <= 12; i++) await carregar(aluno.token, 100 * i);
    const res = await api().get('/api/carteira/movimentos?page=2&limit=5').set(auth(aluno.token));
    expect(res.body.total).toBe(12);
    expect(res.body.dados).toHaveLength(5);
    expect(Number(res.body.dados[0].valor)).toBe(700); // 12,11,10,9,8 | 7,6,...
  });
});
