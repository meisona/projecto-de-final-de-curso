/**
 * Autenticação: logins separados, bloqueio após 3 tentativas,
 * recuperação de senha por e-mail (o registo público já não existe).
 */
// Os e-mails não são enviados: guardamos o link para o usar nos testes
const emailsEnviados = [];
jest.mock('../../services/email', () => ({
  emailConfigurado: () => false,
  enviarEmail: jest.fn(),
  enviarEmailRedefinicao: jest.fn(async (dados) => {
    emailsEnviados.push(dados);
    return { enviado: false, modo: 'teste' };
  }),
  enviarEmailActivacao: jest.fn(async () => ({ enviado: false, modo: 'teste' }))
}));

const { api, pool, CONTAS, repor, criarAluno } = require('../helpers');

const login = (identificador, senha) => api().post('/api/auth/login').send({ identificador, senha });
const loginInterno = (identificador, senha) => api().post('/api/auth/login-interno').send({ identificador, senha });
const tokenDoUltimoEmail = () => new URL(emailsEnviados.at(-1).link).searchParams.get('token');

beforeAll(repor);
afterAll(() => pool.end());

describe('Login do estudante (/api/auth/login)', () => {
  test('entra com o número de estudante', async () => {
    const res = await login(CONTAS.aluno.matricula, 'password');
    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.tipo).toBe('aluno');
  });

  test('aceita o número com espaços (ex.: "245 479")', async () => {
    const res = await login('  245 479 ', 'password');
    expect(res.status).toBe(200);
  });

  test('não aceita o e-mail do estudante (resposta genérica)', async () => {
    const res = await login(CONTAS.aluno.email, 'password');
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Credenciais inválidas');
  });

  test('não deixa entrar a tesouraria nem o admin, sem revelar que existem', async () => {
    for (const email of [CONTAS.tesouraria.email, CONTAS.admin.email]) {
      const res = await login(email, 'password');
      expect(res.status).toBe(401);
      expect(res.body.message).toBe('Credenciais inválidas');
    }
  });
});

describe('Login interno (/api/auth/login-interno)', () => {
  test('tesouraria e admin entram com e-mail', async () => {
    expect((await loginInterno(CONTAS.tesouraria.email, 'password')).body.user.tipo).toBe('tesoureiro');
    expect((await loginInterno(CONTAS.admin.email, 'password')).body.user.tipo).toBe('admin');
  });

  test('um estudante não entra no acesso interno (resposta genérica)', async () => {
    for (const id of [CONTAS.aluno.email, CONTAS.aluno.matricula]) {
      const res = await loginInterno(id, 'password');
      expect(res.status).toBe(401);
      expect(res.body.message).toBe('Credenciais inválidas');
    }
  });

  test('conta inexistente: resposta genérica, sem contador', async () => {
    const res = await loginInterno('ninguem@ISPEKA.ao', 'x');
    expect(res.status).toBe(401);
    expect(res.body.tentativas_restantes).toBeUndefined();
  });
});

describe('Bloqueio após 3 tentativas falhadas', () => {
  let aluno;
  beforeAll(async () => {
    aluno = await criarAluno();
  });

  test('1.ª e 2.ª falhas indicam as tentativas restantes', async () => {
    let res = await login(aluno.matricula, 'errada1');
    expect(res.status).toBe(401);
    expect(res.body.tentativas_restantes).toBe(2);

    res = await login(aluno.matricula, 'errada2');
    expect(res.body.tentativas_restantes).toBe(1);
    expect(res.body.message).toMatch('Resta 1 tentativa');
  });

  test('à 3.ª falha a conta fica bloqueada', async () => {
    const res = await login(aluno.matricula, 'errada3');
    expect(res.status).toBe(423);
    expect(res.body.codigo).toBe('CONTA_BLOQUEADA');
  });

  test('bloqueada, nem a senha certa entra', async () => {
    const res = await login(aluno.matricula, aluno.senha);
    expect(res.status).toBe(423);
  });

  test('entrar com sucesso reinicia o contador', async () => {
    const outro = await criarAluno();
    await login(outro.matricula, 'errada');
    await login(outro.matricula, 'errada');
    expect((await login(outro.matricula, outro.senha)).status).toBe(200);
    const res = await login(outro.matricula, 'errada');
    expect(res.body.tentativas_restantes).toBe(2);
  });

  test('falhas em simultâneo não "perdem" tentativas', async () => {
    const outro = await criarAluno();
    await Promise.all(Array.from({ length: 6 }, () => login(outro.matricula, 'x')));
    const [[u]] = await pool.query('SELECT tentativas_falhadas, bloqueado_em FROM usuarios WHERE id = ?', [outro.usuarioId]);
    expect(u.tentativas_falhadas).toBeGreaterThanOrEqual(3);
    expect(u.bloqueado_em).not.toBeNull();
  });

  test('o admin vê e desbloqueia a conta', async () => {
    const tokenAdmin = (await loginInterno(CONTAS.admin.email, 'password')).body.token;
    const lista = await api().get('/api/admin/usuarios-bloqueados').set('Authorization', `Bearer ${tokenAdmin}`);
    expect(lista.body.map((u) => u.id)).toContain(aluno.usuarioId);

    const res = await api()
      .post(`/api/admin/usuarios/${aluno.usuarioId}/desbloquear`)
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(res.status).toBe(200);
    expect((await login(aluno.matricula, aluno.senha)).status).toBe(200);
  });
});

describe('Recuperação de senha', () => {
  let aluno;
  beforeAll(async () => {
    aluno = await criarAluno();
    for (let i = 0; i < 3; i++) await login(aluno.matricula, 'errada'); // bloquear
  });

  test('a resposta é igual para contas existentes e inexistentes', async () => {
    const existe = await api().post('/api/auth/recuperar-senha').send({ identificador: aluno.matricula });
    const naoExiste = await api().post('/api/auth/recuperar-senha').send({ identificador: 'ISPEKA99999999' });
    expect(existe.status).toBe(200);
    expect(naoExiste.status).toBe(200);
    expect(existe.body.message).toBe(naoExiste.body.message);
  });

  test('o link vai para o e-mail registado e só se guarda o hash do token', async () => {
    const ultimo = emailsEnviados.at(-1);
    expect(ultimo.para.toLowerCase()).toBe(aluno.email.toLowerCase());
    const token = tokenDoUltimoEmail();
    const [linhas] = await pool.query('SELECT token_hash FROM redefinicoes_senha WHERE usuario_id = ?', [aluno.usuarioId]);
    expect(linhas.map((l) => l.token_hash)).not.toContain(token);
    expect(linhas[0].token_hash).toHaveLength(64);
  });

  test('um link inventado é recusado', async () => {
    const res = await api().get('/api/auth/redefinir-senha/inventado');
    expect(res.status).toBe(400);
    expect(res.body.codigo).toBe('LINK_INVALIDO');
  });

  test('um novo pedido invalida o link anterior', async () => {
    const antigo = tokenDoUltimoEmail();
    await api().post('/api/auth/recuperar-senha').send({ identificador: aluno.matricula });
    expect((await api().get(`/api/auth/redefinir-senha/${antigo}`)).status).toBe(400);
    expect((await api().get(`/api/auth/redefinir-senha/${tokenDoUltimoEmail()}`)).status).toBe(200);
  });

  test('recusa uma senha fraca', async () => {
    const res = await api().post('/api/auth/redefinir-senha').send({ token: tokenDoUltimoEmail(), nova_senha: 'fraca' });
    expect(res.status).toBe(400);
  });

  test('redefinir desbloqueia a conta e a nova senha entra', async () => {
    const token = tokenDoUltimoEmail();
    const res = await api().post('/api/auth/redefinir-senha').send({ token, nova_senha: 'NovaSenha2026' });
    expect(res.status).toBe(200);
    expect((await login(aluno.matricula, 'NovaSenha2026')).status).toBe(200);
    expect((await login(aluno.matricula, aluno.senha)).status).toBe(401);
  });

  test('o link só pode ser usado uma vez', async () => {
    const res = await api().post('/api/auth/redefinir-senha').send({ token: tokenDoUltimoEmail(), nova_senha: 'OutraSenha99' });
    expect(res.status).toBe(400);
  });

  test('um link expirado é recusado', async () => {
    await api().post('/api/auth/recuperar-senha').send({ identificador: CONTAS.aluno.matricula });
    const token = tokenDoUltimoEmail();
    await pool.query("UPDATE redefinicoes_senha SET expira_em = NOW() - INTERVAL 1 MINUTE WHERE usado_em IS NULL");
    expect((await api().get(`/api/auth/redefinir-senha/${token}`)).status).toBe(400);
  });

  test('limite de 3 pedidos por conta em 15 minutos', async () => {
    const outro = await criarAluno();
    // A conta foi criada (e activada) há mais tempo: o link de activação já não conta para o limite
    await pool.query(
      'UPDATE redefinicoes_senha SET criado_em = NOW() - INTERVAL 1 HOUR WHERE usuario_id = ?',
      [outro.usuarioId]
    );
    const antes = emailsEnviados.length;
    for (let i = 0; i < 5; i++) await api().post('/api/auth/recuperar-senha').send({ identificador: outro.matricula });
    expect(emailsEnviados.length - antes).toBe(3);
  });
});

describe('Registo público', () => {
  test('já não existe: as contas são criadas pelo administrador', async () => {
    const res = await api().post('/api/auth/registro').send({
      numero_estudante: '245480',
      nome: 'Alguém de Fora',
      email: 'fora@exemplo.com',
      senha: 'Fora12345',
      bi: '000000000LA000',
      curso_id: 1,
      periodo: 'manha'
    });
    expect(res.status).toBe(404);
    const [[{ n }]] = await pool.query("SELECT COUNT(*) AS n FROM usuarios WHERE email = 'fora@exemplo.com'");
    expect(n).toBe(0);
  });
});
