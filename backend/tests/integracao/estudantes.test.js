/**
 * Registo de estudantes pelo administrador e activação da conta pelo estudante.
 */
// Os e-mails não são enviados: guardamos o que seria enviado
const mockEmails = [];
let mockFalharEnvio = false; // eslint-disable-line prefer-const
jest.mock('../../services/email', () => ({
  emailConfigurado: () => false,
  enviarEmail: jest.fn(),
  enviarEmailRedefinicao: jest.fn(async (d) => {
    mockEmails.push({ tipo: 'redefinicao', ...d });
    return { enviado: true };
  }),
  enviarEmailActivacao: jest.fn(async (d) => {
    if (mockFalharEnvio) throw new Error('SMTP indisponível');
    mockEmails.push({ tipo: 'activacao', ...d });
    return { enviado: true };
  })
}));

const { api, pool, repor, auth, tokenAdmin, tokenAluno, tokenTesouraria } = require('../helpers');

beforeAll(repor);
afterAll(() => pool.end());

const ROTA = '/api/admin/estudantes';
const tokenDe = (link) => new URL(link).searchParams.get('token');
const login = (identificador, senha) => api().post('/api/auth/login').send({ identificador, senha });
const activar = (token, nova_senha = 'Minha2026') => api().post('/api/auth/redefinir-senha').send({ token, nova_senha });

let seq = 0;
const estudante = (extra = {}) => {
  seq += 1;
  return {
    nome: `Estudante Novo ${seq}`,
    email: `novo${seq}@aluno.ISPEKA.ao`,
    bi: `00${seq}2345LA04${seq}`,
    telefone: '923456789',
    curso_id: 1,
    periodo: 'manha',
    ...extra
  };
};

let admin;
beforeAll(async () => {
  admin = await tokenAdmin();
});
const registar = (corpo) => api().post(ROTA).set(auth(admin)).send(corpo);

describe('O administrador regista um estudante', () => {
  test('cria a conta por activar e envia o e-mail de activação com o número', async () => {
    const dados = estudante();
    const res = await registar(dados);
    expect(res.status).toBe(201);
    expect(res.body.aluno).toMatchObject({ nome: dados.nome, email: dados.email.toLowerCase() });
    expect(res.body.aluno.numero).toMatch(/^\d{6}$/);
    expect(res.body.email_enviado).toBe(true);
    expect(res.body.link_activacao).toMatch(/\/activar-conta\?token=/);

    const email = mockEmails.at(-1);
    expect(email).toMatchObject({ tipo: 'activacao', para: dados.email.toLowerCase(), numero: res.body.aluno.numero, horas: 72 });

    const [[u]] = await pool.query('SELECT ativada_em, senha FROM usuarios WHERE email = ?', [dados.email]);
    expect(u.ativada_em).toBeNull();
    expect(u.senha.startsWith('$2')).toBe(false); // ainda não tem senha utilizável
  });

  test('antes de activar não consegue entrar, e isso não conta como tentativa falhada', async () => {
    const dados = estudante();
    const { body } = await registar(dados);
    for (let i = 0; i < 4; i++) {
      const res = await login(body.aluno.numero, 'qualquer123');
      expect(res.status).toBe(403);
      expect(res.body.codigo).toBe('CONTA_POR_ACTIVAR');
    }
    const [[u]] = await pool.query('SELECT tentativas_falhadas, bloqueado_em FROM usuarios WHERE email = ?', [dados.email]);
    expect(u.tentativas_falhadas).toBe(0);
    expect(u.bloqueado_em).toBeNull();
  });

  test('o estudante activa pelo link, escolhe a senha e entra com o número', async () => {
    const dados = estudante();
    const { body } = await registar(dados);
    const token = tokenDe(body.link_activacao);

    const info = await api().get(`/api/auth/redefinir-senha/${token}`);
    expect(info.status).toBe(200);
    expect(info.body).toMatchObject({ tipo: 'activacao', numero: body.aluno.numero, nome: 'Estudante' });

    expect((await activar(token, '123')).status).toBe(400); // senha fraca
    const ok = await activar(token);
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ tipo: 'activacao', numero: body.aluno.numero });
    expect(ok.body.message).toMatch(/Conta activada/);

    expect((await login(body.aluno.numero, 'Minha2026')).status).toBe(200);
    expect((await activar(token, 'Outra2026')).status).toBe(400); // link de uso único
  });

  test('o link de activação dura 72 horas', async () => {
    const { body } = await registar(estudante());
    const [[r]] = await pool.query(
      `SELECT TIMESTAMPDIFF(HOUR, NOW(), expira_em) AS horas FROM redefinicoes_senha WHERE token_hash = SHA2(?, 256)`,
      [tokenDe(body.link_activacao)]
    );
    expect(r.horas).toBeGreaterThanOrEqual(71);
    await pool.query('UPDATE redefinicoes_senha SET expira_em = NOW() - INTERVAL 1 MINUTE WHERE token_hash = SHA2(?, 256)', [
      tokenDe(body.link_activacao)
    ]);
    expect((await activar(tokenDe(body.link_activacao))).status).toBe(400);
  });

  test.each([
    ['e-mail inválido', { email: 'nao-e-email' }, 'email'],
    ['sem BI', { bi: '' }, 'bi'],
    ['sem curso', { curso_id: '' }, 'curso_id'],
    ['sem período', { periodo: '' }, 'periodo']
  ])('valida os dados (%s)', async (_, alteracao, campo) => {
    const res = await registar(estudante(alteracao));
    expect(res.status).toBe(400);
    expect(res.body.erros[campo]).toBeDefined();
  });

  test('curso inexistente → 400', async () => {
    const res = await registar(estudante({ curso_id: 9999 }));
    expect(res.status).toBe(400);
    expect(res.body.erros.curso_id).toBeDefined();
  });

  test('não aceita e-mail ou BI repetidos', async () => {
    const base = estudante();
    expect((await registar(base)).status).toBe(201);

    const mesmoEmail = await registar(estudante({ email: base.email.toUpperCase() }));
    expect(mesmoEmail.status).toBe(409);
    expect(mesmoEmail.body.erros.email).toBeDefined();

    const mesmoBi = await registar(estudante({ bi: base.bi.toLowerCase() }));
    expect(mesmoBi.status).toBe(409);
    expect(mesmoBi.body.erros.bi).toBeDefined();
  });
});

describe('Número de estudante automático', () => {
  const maiorNumero = async () =>
    Number(
      (await pool.query("SELECT MAX(CAST(numero_matricula AS UNSIGNED)) AS m FROM alunos WHERE numero_matricula REGEXP '^[0-9]{6}$'"))[0][0].m
    );

  test('é o seguinte ao maior número existente, e o formulário mostra-o antes', async () => {
    const maior = await maiorNumero();
    const previsto = await api().get(`${ROTA}/proximo-numero`).set(auth(admin));
    expect(previsto.body.numero).toBe(String(maior + 1));

    const res = await registar(estudante());
    expect(res.body.aluno.numero).toBe(String(maior + 1));
    const seguinte = await registar(estudante());
    expect(seguinte.body.aluno.numero).toBe(String(maior + 2));
  });

  test('ignora o número que venha no pedido (é sempre o sistema que atribui)', async () => {
    const maior = await maiorNumero();
    const res = await registar(estudante({ numero_estudante: '111111', numero_matricula: '111111' }));
    expect(res.body.aluno.numero).toBe(String(maior + 1));
  });

  test('segue a sequência a partir de um número existente (ex.: 245494 → 245495)', async () => {
    await pool.query("UPDATE alunos SET numero_matricula = '245494' WHERE numero_matricula = (SELECT n FROM (SELECT MAX(numero_matricula) AS n FROM alunos WHERE numero_matricula REGEXP '^[0-9]{6}$') x)");
    const res = await registar(estudante());
    expect(res.body.aluno.numero).toBe('245495');
  });

  test('vários registos ao mesmo tempo: números diferentes e seguidos, sem falhas', async () => {
    const maior = await maiorNumero();
    const respostas = await Promise.all([1, 2, 3, 4, 5].map(() => registar(estudante())));
    expect(respostas.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    const numeros = respostas.map((r) => Number(r.body.aluno.numero)).sort((a, b) => a - b);
    expect(numeros).toEqual([maior + 1, maior + 2, maior + 3, maior + 4, maior + 5]);
  });

  test('a sequência só usa números de 6 algarismos', async () => {
    const maior = await maiorNumero();
    expect(maior).toBeLessThan(1000000);
  });
});

describe('Falhas de e-mail', () => {
  test('se o e-mail falhar, o estudante fica registado e pode reenviar-se a activação', async () => {
    mockFalharEnvio = true;
    const dados = estudante();
    const res = await registar(dados);
    mockFalharEnvio = false;
    expect(res.status).toBe(201);
    expect(res.body.email_enviado).toBe(false);
    expect(res.body.erro_email).toMatch(/Reenviar/);

    const reenvio = await api().post(`${ROTA}/${res.body.aluno.id}/reenviar-activacao`).set(auth(admin));
    expect(reenvio.status).toBe(200);
    expect(reenvio.body.email_enviado).toBe(true);
  });
});

describe('Reenviar activação e "Esqueceu a senha?"', () => {
  test('reenviar invalida o link anterior; o novo funciona', async () => {
    const { body } = await registar(estudante());
    const antigo = tokenDe(body.link_activacao);
    const reenvio = await api().post(`${ROTA}/${body.aluno.id}/reenviar-activacao`).set(auth(admin));
    expect(reenvio.status).toBe(200);
    expect((await activar(antigo)).status).toBe(400);
    expect((await activar(tokenDe(reenvio.body.link_activacao))).status).toBe(200);

    // Conta já activada: não há nada para reenviar
    expect((await api().post(`${ROTA}/${body.aluno.id}/reenviar-activacao`).set(auth(admin))).status).toBe(409);
    expect((await api().post(`${ROTA}/999999/reenviar-activacao`).set(auth(admin))).status).toBe(404);
  });

  test('numa conta por activar, "Esqueceu a senha?" envia de novo a activação', async () => {
    const { body } = await registar(estudante());
    const res = await api().post('/api/auth/recuperar-senha').send({ identificador: body.aluno.numero });
    expect(res.status).toBe(200);
    const email = mockEmails.at(-1);
    expect(email.tipo).toBe('activacao');
    expect(email.link).toMatch(/\/activar-conta\?token=/);
    expect((await activar(tokenDe(email.link))).status).toBe(200);
    expect((await login(body.aluno.numero, 'Minha2026')).status).toBe(200);
  });

  test('numa conta activada, "Esqueceu a senha?" continua a enviar a redefinição normal', async () => {
    await api().post('/api/auth/recuperar-senha').send({ identificador: '245479' });
    expect(mockEmails.at(-1).tipo).toBe('redefinicao');
    const info = await api().get(`/api/auth/redefinir-senha/${tokenDe(mockEmails.at(-1).link)}`);
    expect(info.body.tipo).toBe('redefinicao');
    expect(info.body.numero).toBeUndefined();
  });
});

describe('Importar uma lista de estudantes', () => {
  test('atribui números seguidos às linhas válidas e devolve as inválidas com o número da linha', async () => {
    const [[{ m }]] = await pool.query(
      "SELECT MAX(CAST(numero_matricula AS UNSIGNED)) AS m FROM alunos WHERE numero_matricula REGEXP '^[0-9]{6}$'"
    );
    const texto = [
      'nome;email;bi;telefone;curso;periodo',
      'Ana Fernandes;ana.f@aluno.ISPEKA.ao;004561237LA041;923111222;Engenharia Informatica;Manhã',
      'Bruno Costa;bruno.c@aluno.ISPEKA.ao;004561238LA042;923111223;2;noite',
      'Sem Email;;004561239LA043;923111224;1;tarde',
      'Curso Errado;errado@aluno.ISPEKA.ao;004561240LA044;923111225;Medicina;tarde',
      'Repetido;ana.f@aluno.ISPEKA.ao;004561241LA045;923111226;1;tarde',
      '',
      'Carla Dias;carla.d@aluno.ISPEKA.ao;004561242LA046;;GESTAO DE EMPRESAS;Noite'
    ].join('\n');

    const res = await api().post(`${ROTA}/importar`).set(auth(admin)).send({ texto });
    expect(res.status).toBe(201);
    expect(res.body.criados.map((c) => c.nome)).toEqual(['Ana Fernandes', 'Bruno Costa', 'Carla Dias']);
    expect(res.body.criados.map((c) => Number(c.numero))).toEqual([m + 1, m + 2, m + 3]);
    expect(res.body.erros.map((e) => e.linha)).toEqual([4, 5, 6]);
    expect(res.body.erros[0]).toMatchObject({ nome: 'Sem Email' });
    expect(res.body.erros[0].mensagem).toMatch(/E-mail inválido/);
    expect(res.body.erros[1].mensagem).toMatch(/Curso desconhecido/);
    expect(res.body.erros[2].mensagem).toMatch(/Já existe/);
    expect(res.body.links_activacao).toHaveLength(3);

    const [[carla]] = await pool.query('SELECT a.curso_id, a.periodo FROM alunos a WHERE a.numero_matricula = ?', [
      String(m + 3)
    ]);
    const [[gestao]] = await pool.query("SELECT id FROM cursos WHERE nome = 'Gestao de Empresas'");
    expect(carla).toEqual({ curso_id: gestao.id, periodo: 'noite' });
  });

  test('aceita o formato antigo (com uma coluna de número no início), ignorando esse número', async () => {
    const texto = '999001;Diana Lopes;diana.l@aluno.ISPEKA.ao;004561243LA047;923111227;1;manha';
    const res = await api().post(`${ROTA}/importar`).set(auth(admin)).send({ texto });
    expect(res.body.criados).toHaveLength(1);
    expect(res.body.criados[0].numero).not.toBe('999001');
    expect(res.body.criados[0].nome).toBe('Diana Lopes');
  });

  test('lista vazia → 400', async () => {
    expect((await api().post(`${ROTA}/importar`).set(auth(admin)).send({ texto: '  \n ' })).status).toBe(400);
  });
});

describe('Lista de estudantes', () => {
  test('mostra o estado de cada conta, com resumo e filtros', async () => {
    const todos = await api().get(`${ROTA}?limit=200`).set(auth(admin));
    expect(todos.status).toBe(200);
    expect(todos.body.resumo.activas + todos.body.resumo.por_activar).toBe(todos.body.resumo.total);

    const pendentes = await api().get(`${ROTA}?estado=por_activar&limit=200`).set(auth(admin));
    expect(pendentes.body.dados.length).toBe(todos.body.resumo.por_activar);
    expect(pendentes.body.dados.every((d) => d.estado === 'por_activar' && d.activacao_expira_em)).toBe(true);

    const activas = await api().get(`${ROTA}?estado=activa&limit=200`).set(auth(admin));
    expect(activas.body.dados.every((d) => d.estado === 'activa')).toBe(true);

    const pesquisa = await api().get(`${ROTA}?q=Bruno Costa`).set(auth(admin));
    expect(pesquisa.body.dados.map((d) => d.nome)).toEqual(['Bruno Costa']);

    const curso2 = await api().get(`${ROTA}?curso_id=2&limit=200`).set(auth(admin));
    expect(curso2.body.dados.every((d) => d.curso_id === 2)).toBe(true);
  });
});

describe('Permissões', () => {
  test('só o administrador regista e vê estudantes', async () => {
    const aluno = await tokenAluno();
    const tes = await tokenTesouraria();
    for (const token of [aluno, tes]) {
      expect((await api().get(ROTA).set(auth(token))).status).toBe(403);
      expect((await api().post(ROTA).set(auth(token)).send(estudante())).status).toBe(403);
      expect((await api().post(`${ROTA}/importar`).set(auth(token)).send({ texto: 'x' })).status).toBe(403);
    }
    expect((await api().get(ROTA)).status).toBe(401);
  });
});
