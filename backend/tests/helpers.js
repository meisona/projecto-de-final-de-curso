/**
 * Utilitários partilhados pelos testes de integração.
 */
const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../app');
const pool = require('../config/database');

const api = () => request(app);

// Contas de exemplo do schema.sql (senha: password)
const CONTAS = {
  aluno: { matricula: '245479', email: 'joao.silva@aluno.ISPEKA.ao', senha: 'password' },
  admin: { email: 'admin@ISPEKA.ao', senha: 'password' },
  tesouraria: { email: 'tesouraria@ISPEKA.ao', senha: 'password' }
};

// INSERTs de exemplo do schema.sql (lidos uma vez)
const SEEDS = fs
  .readFileSync(path.join(__dirname, '..', '..', 'database', 'schema.sql'), 'utf8')
  .split('\n')
  .filter((l) => !l.trim().startsWith('--'))
  .join('\n')
  .split(/;\s*\n/)
  .map((s) => s.trim())
  .filter((s) => /^INSERT/i.test(s));

/** Apaga todos os dados e repõe os dados de exemplo do schema.sql. */
const repor = async () => {
  const conn = await pool.getConnection();
  try {
    const [tabelas] = await conn.query(
      "SELECT TABLE_NAME AS t FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'"
    );
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const { t } of tabelas) await conn.query(`TRUNCATE TABLE \`${t}\``);
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    for (const s of SEEDS) await conn.query(s);
  } finally {
    conn.release();
  }
};

/** Inicia sessão e devolve o token. */
const entrar = async (identificador, senha, { interno = false } = {}) => {
  const res = await api()
    .post(interno ? '/api/auth/login-interno' : '/api/auth/login')
    .send({ identificador, senha });
  if (res.status !== 200) throw new Error(`Login falhou (${res.status}): ${res.body.message}`);
  return res.body.token;
};

const tokenAluno = () => entrar(CONTAS.aluno.matricula, CONTAS.aluno.senha);
const tokenAdmin = () => entrar(CONTAS.admin.email, CONTAS.admin.senha, { interno: true });
const tokenTesouraria = () => entrar(CONTAS.tesouraria.email, CONTAS.tesouraria.senha, { interno: true });

let contador = 0;
let tokenAdminCache = null;

/**
 * Cria um estudante pelo fluxo real: o admin regista-o (POST /api/admin/estudantes),
 * o estudante activa a conta pelo link e escolhe a senha, e entra.
 * Devolve { token, matricula, senha, email, alunoId, usuarioId }.
 */
const criarAluno = async (dados = {}) => {
  contador += 1;
  const senha = dados.senha || 'Teste12345';
  const corpo = {
    nome: `Aluno Teste ${contador}`,
    email: `aluno${contador}.${Date.now()}@aluno.ISPEKA.ao`,
    bi: `00${contador}TESTE`,
    telefone: '923000000',
    curso_id: 1,
    periodo: 'noite',
    ...dados
  };
  delete corpo.senha;

  if (!tokenAdminCache) tokenAdminCache = await tokenAdmin();
  const res = await api().post('/api/admin/estudantes').set('Authorization', `Bearer ${tokenAdminCache}`).send(corpo);
  if (res.status !== 201) throw new Error(`Registo falhou: ${res.body.message}`);

  const tokenActivacao = new URL(res.body.link_activacao).searchParams.get('token');
  const activar = await api().post('/api/auth/redefinir-senha').send({ token: tokenActivacao, nova_senha: senha });
  if (activar.status !== 200) throw new Error(`Activação falhou: ${activar.body.message}`);

  const matricula = res.body.aluno.numero;
  const [[linha]] = await pool.query(
    'SELECT a.id AS alunoId, a.usuario_id AS usuarioId FROM alunos a WHERE a.numero_matricula = ?',
    [matricula]
  );
  const token = await entrar(matricula, senha);
  return { token, matricula, senha, email: corpo.email, ...linha };
};

/** Cria uma propina directamente na base de dados. */
const criarPropina = async (alunoId, { valor = 45000, vencimento = '2099-01-10', ativo = 1, mes = 1, ano = 2099 } = {}) => {
  const [r] = await pool.query(
    `INSERT INTO propinas (aluno_id, descricao, mes, ano_letivo, valor, multa, valor_total, data_vencimento, status, tem_multa, ativo)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?, 'pendente', 0, ?)`,
    [alunoId, `Propina teste ${mes}/${ano}`, mes, ano, valor, valor, vencimento, ativo]
  );
  return r.insertId;
};

const carregar = (token, valor, metodo = 'multicaixa', telefone = '923456789') =>
  api().post('/api/carteira/carregar').set('Authorization', `Bearer ${token}`).send({ valor, metodo, telefone });

const auth = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = {
  api,
  pool,
  CONTAS,
  repor,
  entrar,
  tokenAluno,
  tokenAdmin,
  tokenTesouraria,
  criarAluno,
  criarPropina,
  carregar,
  auth
};
