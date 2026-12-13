/**
 * Funcionários da tesouraria registados pelo administrador: activação por e-mail,
 * entrada interna, desactivação do acesso.
 */
const mockEmails = [];
jest.mock('../../services/email', () => ({
  emailConfigurado: () => false,
  enviarEmail: jest.fn(),
  enviarEmailRedefinicao: jest.fn(async (d) => {
    mockEmails.push({ tipo: 'redefinicao', ...d });
    return { enviado: true };
  }),
  enviarEmailActivacao: jest.fn(async (d) => {
    mockEmails.push({ tipo: 'activacao-aluno', ...d });
    return { enviado: true };
  }),
  enviarEmailActivacaoFuncionario: jest.fn(async (d) => {
    mockEmails.push({ tipo: 'activacao-funcionario', ...d });
    return { enviado: true };
  })
}));

const { api, pool, repor, auth, tokenAdmin, tokenAluno, tokenTesouraria } = require('../helpers');

beforeAll(repor);
afterAll(() => pool.end());

const ROTA = '/api/admin/funcionarios';
const tokenDe = (link) => new URL(link).searchParams.get('token');
const loginInterno = (identificador, senha) => api().post('/api/auth/login-interno').send({ identificador, senha });
const activar = (token, nova_senha = 'Tesouro2026') => api().post('/api/auth/redefinir-senha').send({ token, nova_senha });

let admin;
let seq = 0;
const funcionario = (extra = {}) => {
  seq += 1;
  return { nome: `Funcionario Tesouraria ${seq}`, email: `func${seq}@ispeka.ao`, ...extra };
};
const registar = (corpo) => api().post(ROTA).set(auth(admin)).send(corpo);

beforeAll(async () => {
  admin = await tokenAdmin();
});

describe('O administrador regista um funcionário da tesouraria', () => {
  test('cria a conta por activar e envia o e-mail com a entrada interna', async () => {
    const dados = funcionario();
    const res = await registar(dados);
    expect(res.status).toBe(201);
    expect(res.body.funcionario).toMatchObject({ nome: dados.nome, email: dados.email });
    expect(res.body.link_activacao).toMatch(/\/activar-conta\?token=/);

    const email = mockEmails.at(-1);
    expect(email).toMatchObject({ tipo: 'activacao-funcionario', para: dados.email, horas: 72 });
    expect(email.entrada).toBe('http://localhost:3000/acesso-interno');

    const [[u]] = await pool.query('SELECT tipo, ativo, ativada_em FROM usuarios WHERE email = ?', [dados.email]);
    expect(u).toMatchObject({ tipo: 'tesoureiro', ativo: 1, ativada_em: null });
  });

  test('activa pelo link e entra pela entrada interna, com acesso à tesouraria', async () => {
    const dados = funcionario();
    const { body } = await registar(dados);
    const token = tokenDe(body.link_activacao);

    expect((await loginInterno(dados.email, 'Qualquer123')).body.codigo).toBe('CONTA_POR_ACTIVAR');

    const info = await api().get(`/api/auth/redefinir-senha/${token}`);
    expect(info.body).toMatchObject({ tipo: 'activacao', perfil: 'interno' });
    expect(info.body.numero).toBeUndefined();

    const ok = await activar(token);
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ perfil: 'interno', numero: null });
    expect(ok.body.message).toMatch(/e-mail/);

    const entrar = await loginInterno(dados.email, 'Tesouro2026');
    expect(entrar.status).toBe(200);
    expect(entrar.body.user.tipo).toBe('tesoureiro');
    expect((await api().get('/api/tesouraria/resumo').set(auth(entrar.body.token))).status).toBe(200);
    // ...mas não às páginas do administrador
    expect((await api().get(ROTA).set(auth(entrar.body.token))).status).toBe(403);
  });

  test('o funcionário não entra pelo portal do estudante', async () => {
    const dados = funcionario();
    const { body } = await registar(dados);
    await activar(tokenDe(body.link_activacao));
    const res = await api().post('/api/auth/login').send({ identificador: dados.email, senha: 'Tesouro2026' });
    expect(res.status).toBe(401);
  });

  test.each([
    ['nome curto', { nome: 'Jo' }, 'nome'],
    ['e-mail inválido', { email: 'sem-arroba' }, 'email']
  ])('valida os dados (%s)', async (_, alteracao, campo) => {
    const res = await registar(funcionario(alteracao));
    expect(res.status).toBe(400);
    expect(res.body.erros[campo]).toBeDefined();
  });

  test('não aceita um e-mail que já tenha conta (incluindo de estudantes)', async () => {
    const res = await registar(funcionario({ email: 'joao.silva@aluno.ISPEKA.ao' }));
    expect(res.status).toBe(409);
    expect(res.body.erros.email).toBeDefined();
  });

  test('"Esqueceu a senha?" numa conta por activar envia o e-mail de activação da tesouraria', async () => {
    const dados = funcionario();
    await registar(dados);
    await api().post('/api/auth/recuperar-senha').send({ identificador: dados.email });
    expect(mockEmails.at(-1)).toMatchObject({ tipo: 'activacao-funcionario', para: dados.email });
  });
});

describe('Desactivar o acesso de um funcionário', () => {
  let dados;
  let id;
  let sessao;

  beforeAll(async () => {
    dados = funcionario();
    const { body } = await registar(dados);
    id = body.funcionario.id;
    await activar(tokenDe(body.link_activacao));
    sessao = (await loginInterno(dados.email, 'Tesouro2026')).body.token;
  });

  test('termina a sessão de imediato e impede novas entradas', async () => {
    expect((await api().get('/api/tesouraria/resumo').set(auth(sessao))).status).toBe(200);

    const res = await api().patch(`${ROTA}/${id}/acesso`).set(auth(admin)).send({ ativo: false });
    expect(res.status).toBe(200);

    const pedido = await api().get('/api/tesouraria/resumo').set(auth(sessao));
    expect(pedido.status).toBe(401);
    expect(pedido.body.codigo).toBe('SESSAO_TERMINADA');

    const entrar = await loginInterno(dados.email, 'Tesouro2026');
    expect(entrar.status).toBe(403);
    expect(entrar.body.codigo).toBe('CONTA_DESACTIVADA');
  });

  test('uma conta desactivada não recebe links de recuperação', async () => {
    const antes = mockEmails.length;
    const res = await api().post('/api/auth/recuperar-senha').send({ identificador: dados.email });
    expect(res.status).toBe(200); // mesma resposta de sempre
    expect(mockEmails.length).toBe(antes);
  });

  test('reactivar devolve o acesso com a mesma senha', async () => {
    expect((await api().patch(`${ROTA}/${id}/acesso`).set(auth(admin)).send({ ativo: true })).status).toBe(200);
    expect((await loginInterno(dados.email, 'Tesouro2026')).status).toBe(200);
  });

  test('desactivar invalida o link de activação pendente', async () => {
    const outro = funcionario();
    const { body } = await registar(outro);
    await api().patch(`${ROTA}/${body.funcionario.id}/acesso`).set(auth(admin)).send({ ativo: false });
    expect((await activar(tokenDe(body.link_activacao))).status).toBe(400);
    // reenviar a activação de uma conta desactivada é recusado
    expect((await api().post(`${ROTA}/${body.funcionario.id}/reenviar-activacao`).set(auth(admin))).status).toBe(409);
  });

  test('só funciona em contas da tesouraria (não em estudantes nem no admin)', async () => {
    const [[joao]] = await pool.query("SELECT id FROM usuarios WHERE email = 'joao.silva@aluno.ISPEKA.ao'");
    const [[adm]] = await pool.query("SELECT id FROM usuarios WHERE tipo = 'admin' LIMIT 1");
    expect((await api().patch(`${ROTA}/${joao.id}/acesso`).set(auth(admin)).send({ ativo: false })).status).toBe(404);
    expect((await api().patch(`${ROTA}/${adm.id}/acesso`).set(auth(admin)).send({ ativo: false })).status).toBe(404);
    expect((await api().patch(`${ROTA}/${joao.id}/acesso`).set(auth(admin)).send({ ativo: 'nao' })).status).toBe(400);
  });
});

describe('Lista e permissões', () => {
  test('lista os funcionários com o estado de cada conta', async () => {
    const res = await api().get(ROTA).set(auth(admin));
    expect(res.status).toBe(200);
    const { resumo, dados } = res.body;
    expect(resumo.activas + resumo.por_activar + resumo.desactivadas).toBe(resumo.total);
    expect(dados).toHaveLength(resumo.total);
    expect(dados.some((f) => f.email === 'tesouraria@ISPEKA.ao' && f.estado === 'activa')).toBe(true);
    expect(dados.some((f) => f.estado === 'desactivada')).toBe(true);
    expect(dados.every((f) => !('senha' in f))).toBe(true);

    const pendentes = await api().get(`${ROTA}?estado=por_activar`).set(auth(admin));
    expect(pendentes.body.dados.every((f) => f.estado === 'por_activar')).toBe(true);
  });

  test('só o administrador regista funcionários', async () => {
    const aluno = await tokenAluno();
    const tes = await tokenTesouraria();
    for (const token of [aluno, tes]) {
      expect((await api().post(ROTA).set(auth(token)).send(funcionario())).status).toBe(403);
      expect((await api().get(ROTA).set(auth(token))).status).toBe(403);
    }
  });
});
