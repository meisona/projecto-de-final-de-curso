/**
 * Recibos em PDF, permissões entre perfis, perfil do estudante,
 * painel da tesouraria e rotas inexistentes.
 */
const {
  api, pool, repor, criarAluno, criarPropina, carregar, auth, tokenAluno, tokenAdmin, tokenTesouraria
} = require('../helpers');

beforeAll(repor);
afterAll(() => pool.end());

const ehPdf = (res) => res.headers['content-type'] === 'application/pdf' && res.body.subarray(0, 4).toString() === '%PDF';
const pdf = (req) => req.buffer(true).parse((res, cb) => {
  const partes = [];
  res.on('data', (c) => partes.push(c));
  res.on('end', () => cb(null, Buffer.concat(partes)));
});

/** Cria um aluno com N propinas pagas pela carteira e devolve os ids dos pagamentos. */
const alunoComPagamentos = async (n = 2) => {
  const aluno = await criarAluno();
  await carregar(aluno.token, 100000);
  const ids = [];
  for (let i = 1; i <= n; i++) ids.push(await criarPropina(aluno.alunoId, { valor: 10000, mes: i }));
  const res = await api().post('/api/carteira/pagar').set(auth(aluno.token)).send({ propina_ids: ids });
  return { ...aluno, pagamentos: res.body.pagamentos.map((p) => p.pagamento_id) };
};

describe('Recibos em PDF', () => {
  let a;
  let b;
  beforeAll(async () => {
    a = await alunoComPagamentos(2);
    b = await alunoComPagamentos(1);
  });

  test('o aluno descarrega o recibo de um pagamento', async () => {
    const res = await pdf(api().get(`/api/pagamentos/recibo?ids=${a.pagamentos[0]}`).set(auth(a.token)));
    expect(res.status).toBe(200);
    expect(ehPdf(res)).toBe(true);
    expect(res.headers['content-disposition']).toMatch(/recibo-REC-\d{4}-\d{6}\.pdf/);
  });

  test('recibo agrupado de vários pagamentos', async () => {
    const res = await pdf(api().get(`/api/pagamentos/recibo?ids=${a.pagamentos.join(',')}`).set(auth(a.token)));
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toMatch(/REC-\d{4}-AG-/);
  });

  test('a mesma selecção dá sempre o mesmo número de recibo', async () => {
    const r1 = await pdf(api().get(`/api/pagamentos/recibo?ids=${a.pagamentos.join(',')}`).set(auth(a.token)));
    const r2 = await pdf(api().get(`/api/pagamentos/recibo?ids=${[...a.pagamentos].reverse().join(',')}`).set(auth(a.token)));
    expect(r1.headers['content-disposition']).toBe(r2.headers['content-disposition']);
  });

  test('um aluno não consegue o recibo de outro', async () => {
    const res = await api().get(`/api/pagamentos/recibo?ids=${b.pagamentos[0]}`).set(auth(a.token));
    expect(res.status).toBe(404);
  });

  test('não emite recibo de pagamento não confirmado', async () => {
    const [[pend]] = await pool.query("SELECT id FROM propinas WHERE aluno_id = 1 AND status <> 'pago' LIMIT 1");
    const [r] = await pool.query(
      "INSERT INTO pagamentos (propina_id, valor, metodo_pagamento, referencia, data_pagamento, status) VALUES (?, 1000, 'deposito', 'X1', NOW(), 'pendente')",
      [pend.id]
    );
    const res = await api().get(`/api/pagamentos/recibo?ids=${r.insertId}`).set(auth(await tokenAluno()));
    expect(res.status).toBe(400);
  });

  test('a tesouraria emite a 2.ª via de qualquer aluno', async () => {
    const res = await pdf(api().get(`/api/tesouraria/recibo?ids=${b.pagamentos[0]}`).set(auth(await tokenTesouraria())));
    expect(res.status).toBe(200);
    expect(ehPdf(res)).toBe(true);
  });

  test('a tesouraria não junta alunos diferentes no mesmo recibo', async () => {
    const res = await api()
      .get(`/api/tesouraria/recibo?ids=${a.pagamentos[0]},${b.pagamentos[0]}`)
      .set(auth(await tokenTesouraria()));
    expect(res.status).toBe(400);
  });

  test('limite de 50 pagamentos por recibo', async () => {
    const ids = Array.from({ length: 51 }, (_, i) => i + 1).join(',');
    const res = await api().get(`/api/pagamentos/recibo?ids=${ids}`).set(auth(a.token));
    expect(res.status).toBe(400);
  });
});

describe('Permissões entre perfis', () => {
  test('sem sessão: 401', async () => {
    expect((await api().get('/api/carteira')).status).toBe(401);
    expect((await api().get('/api/tesouraria/resumo')).status).toBe(401);
  });

  test('token inválido: 401', async () => {
    expect((await api().get('/api/carteira').set(auth('token.falso.123'))).status).toBe(401);
  });

  test('o aluno não acede à tesouraria nem à administração', async () => {
    const t = await tokenAluno();
    expect((await api().get('/api/tesouraria/resumo').set(auth(t))).status).toBe(403);
    expect((await api().get('/api/tesouraria/recibo?ids=1').set(auth(t))).status).toBe(403);
    expect((await api().get('/api/admin/dashboard').set(auth(t))).status).toBe(403);
  });

  test('a tesouraria não acede à administração nem à carteira do aluno', async () => {
    const t = await tokenTesouraria();
    expect((await api().get('/api/admin/dashboard').set(auth(t))).status).toBe(403);
    expect((await api().get('/api/admin/usuarios-bloqueados').set(auth(t))).status).toBe(403);
    expect((await api().get('/api/carteira').set(auth(t))).status).toBe(403);
  });

  test('o admin acede à tesouraria', async () => {
    expect((await api().get('/api/tesouraria/resumo').set(auth(await tokenAdmin()))).status).toBe(200);
  });

  test('rota inexistente da API: 404 em JSON', async () => {
    const res = await api().get('/api/nao-existe');
    expect(res.status).toBe(404);
    expect(res.body.message).toBeDefined();
  });
});

describe('Perfil do estudante', () => {
  let aluno;
  beforeAll(async () => {
    aluno = await criarAluno({ periodo: 'manha' });
  });

  const dados = (extra = {}) => ({
    nome: 'Nome Actualizado',
    email: `actualizado.${Date.now()}@aluno.ISPEKA.ao`,
    telefone: '925 111 222',
    endereco: 'Kalandula, Malanje',
    periodo: 'tarde',
    ...extra
  });

  test('actualiza nome, contactos e período', async () => {
    const res = await api().put('/api/alunos/perfil').set(auth(aluno.token)).send(dados());
    expect(res.status).toBe(200);
    expect(res.body.aluno.periodo).toBe('tarde');
    expect(res.body.aluno.nome).toBe('Nome Actualizado');
  });

  test('matrícula, curso e BI não podem ser alterados pelo aluno', async () => {
    const res = await api()
      .put('/api/alunos/perfil')
      .set(auth(aluno.token))
      .send(dados({ numero_matricula: 'HACK', curso_id: 5, bi: 'FALSO' }));
    expect(res.status).toBe(200);
    expect(res.body.aluno.numero_matricula).toBe(aluno.matricula);
    expect(res.body.aluno.curso_id).toBe(1);
    expect(res.body.aluno.bi).not.toBe('FALSO');
  });

  test('não aceita o e-mail de outra conta', async () => {
    const res = await api().put('/api/alunos/perfil').set(auth(aluno.token)).send(dados({ email: 'joao.silva@aluno.ISPEKA.ao' }));
    expect(res.status).toBe(400);
  });

  test('alterar a senha exige a senha actual correcta', async () => {
    let res = await api().put('/api/auth/senha').set(auth(aluno.token)).send({ senha_atual: 'errada', nova_senha: 'Nova2026senha' });
    expect(res.status).toBe(400);
    res = await api().put('/api/auth/senha').set(auth(aluno.token)).send({ senha_atual: aluno.senha, nova_senha: 'Nova2026senha' });
    expect(res.status).toBe(200);
    expect((await api().post('/api/auth/login').send({ identificador: aluno.matricula, senha: 'Nova2026senha' })).status).toBe(200);
  });
});

describe('Painel da tesouraria', () => {
  test('a conferência dos saldos bate certo depois de todos os testes', async () => {
    const res = await api().get('/api/tesouraria/resumo').set(auth(await tokenTesouraria()));
    expect(res.status).toBe(200);
    expect(res.body.carteiras_com_divergencia).toBe(0);
    expect(res.body.carteiras.saldo_total).toBeGreaterThan(0);
  });

  test('movimentos paginados com totais', async () => {
    const res = await api().get('/api/tesouraria/movimentos?page=1&limit=5').set(auth(await tokenTesouraria()));
    expect(res.status).toBe(200);
    expect(res.body.dados.length).toBeLessThanOrEqual(5);
    expect(res.body.total).toBeGreaterThan(0);
    expect(res.body.totais.creditos).toBeGreaterThan(0);
  });
});
