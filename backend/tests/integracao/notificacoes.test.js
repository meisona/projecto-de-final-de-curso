/**
 * Notificações da tesouraria: cada pagamento de propinas gera uma notificação,
 * com estado "lida" individual por utilizador da tesouraria.
 */
const { api, pool, repor, criarAluno, criarPropina, carregar, auth, tokenAluno, tokenTesouraria, tokenAdmin } = require('../helpers');

beforeAll(repor);
afterAll(() => pool.end());

const contagem = async (token) => (await api().get('/api/tesouraria/notificacoes/contagem').set(auth(token))).body;
const lista = async (token, q = '') => (await api().get(`/api/tesouraria/notificacoes${q}`).set(auth(token))).body;

const pagarPropinas = async (aluno, n) => {
  await carregar(aluno.token, 100000);
  const ids = [];
  for (let i = 1; i <= n; i++) ids.push(await criarPropina(aluno.alunoId, { valor: 10000, mes: i, ano: 2099 }));
  return api().post('/api/carteira/pagar').set(auth(aluno.token)).send({ propina_ids: ids });
};

describe('Notificações de pagamento', () => {
  let tes;
  let aluno;
  beforeAll(async () => {
    tes = await tokenTesouraria();
    aluno = await criarAluno({ nome: 'Rosa Kiala' });
  });

  test('sem pagamentos, não há notificações', async () => {
    expect(await contagem(tes)).toEqual({ nao_lidas: 0, ultima_id: 0 });
  });

  test('um carregamento não gera notificação, só os pagamentos', async () => {
    await carregar(aluno.token, 5000);
    expect((await contagem(tes)).nao_lidas).toBe(0);
  });

  test('um pagamento de 3 propinas gera UMA notificação com o resumo', async () => {
    const res = await pagarPropinas(aluno, 3);
    expect(res.status).toBe(201);

    const { nao_lidas, dados } = await lista(tes);
    expect(nao_lidas).toBe(1);
    expect(dados[0].titulo).toBe('Rosa Kiala pagou 3 propinas');
    expect(dados[0].mensagem).toMatch(aluno.matricula);
    expect(dados[0].mensagem).toMatch('30 000 Kz');
    expect(dados[0].lote).toBe(res.body.lote);
    expect(dados[0].lida).toBe(false);
  });

  test('o estado "lida" é de cada utilizador', async () => {
    const [n] = (await lista(tes)).dados;
    await api().post(`/api/tesouraria/notificacoes/${n.id}/lida`).set(auth(tes));
    expect((await contagem(tes)).nao_lidas).toBe(0);
    // o admin ainda não a leu
    expect((await contagem(await tokenAdmin())).nao_lidas).toBe(1);
  });

  test('"desde" devolve só as notificações novas', async () => {
    const { ultima_id } = await contagem(tes);
    await pagarPropinas(await criarAluno(), 1);
    const { dados } = await lista(tes, `?desde=${ultima_id}`);
    expect(dados).toHaveLength(1);
    expect(dados[0].titulo).toMatch('pagou 1 propina');
  });

  test('marcar todas como lidas', async () => {
    await pagarPropinas(await criarAluno(), 2);
    expect((await contagem(tes)).nao_lidas).toBeGreaterThan(0);
    const res = await api().post('/api/tesouraria/notificacoes/lidas').set(auth(tes));
    expect(res.body.nao_lidas).toBe(0);
  });

  test('os estudantes não têm acesso às notificações', async () => {
    const res = await api().get('/api/tesouraria/notificacoes').set(auth(await tokenAluno()));
    expect(res.status).toBe(403);
  });

  test('se a notificação falhar, o pagamento continua gravado', async () => {
    const outro = await criarAluno();
    await pool.query('RENAME TABLE notificacoes_lidas TO nl_tmp, notificacoes TO n_tmp');
    const erro = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await pagarPropinas(outro, 1);
      expect(res.status).toBe(201);
      const [[p]] = await pool.query("SELECT COUNT(*) AS n FROM propinas WHERE aluno_id = ? AND status = 'pago'", [outro.alunoId]);
      expect(p.n).toBe(1);
    } finally {
      erro.mockRestore();
      await pool.query('RENAME TABLE nl_tmp TO notificacoes_lidas, n_tmp TO notificacoes');
    }
  });
});
