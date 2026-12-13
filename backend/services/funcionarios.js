/**
 * Funcionários da tesouraria, registados pelo administrador.
 *
 * O administrador indica o nome e o e-mail; o funcionário recebe um e-mail para activar a
 * conta e escolher a senha, e entra pela entrada interna (e-mail + senha).
 * Quando um funcionário deixa a tesouraria, o administrador desactiva o acesso: a sessão
 * termina de imediato e a conta deixa de conseguir entrar (o histórico fica guardado).
 */
const crypto = require('crypto');
const pool = require('../config/database');
const { validarDadosPessoais } = require('./validacao');
const { enviarEmailActivacaoFuncionario, emailConfigurado } = require('./email');
const links = require('./links');

const PERFIL = 'tesoureiro';

class ErroFuncionario extends Error {
  constructor(status, message, erros = undefined) {
    super(message);
    this.status = status;
    this.erros = erros;
  }
}

const enderecoEntrada = () => `${(process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '')}/acesso-interno`;

const enviarActivacao = async ({ email, nome, link, minutos }) => {
  try {
    const envio = await enviarEmailActivacaoFuncionario({ para: email, nome, link, horas: minutos / 60, entrada: enderecoEntrada() });
    return { email_enviado: Boolean(envio?.enviado) };
  } catch (erro) {
    console.error('Falha ao enviar o e-mail de activação (funcionário):', erro.message);
    return {
      email_enviado: false,
      erro_email: `O funcionário foi registado, mas o e-mail não foi enviado: ${erro.message} Depois de corrigir, use "Reenviar activação".`
    };
  }
};

/** Regista um funcionário da tesouraria (conta por activar). */
const criar = async (entrada, { ip = null } = {}) => {
  const { erros, dados } = validarDadosPessoais(entrada, { periodoObrigatorio: false });
  delete erros.periodo;
  if (Object.keys(erros).length) throw new ErroFuncionario(400, Object.values(erros)[0], erros);

  const conn = await pool.getConnection();
  let criado;
  try {
    await conn.beginTransaction();
    const [[existente]] = await conn.query('SELECT id FROM usuarios WHERE email = ?', [dados.email]);
    if (existente) {
      throw new ErroFuncionario(409, 'Já existe uma conta com este e-mail', { email: 'Já existe uma conta com este e-mail' });
    }
    const senhaBloqueada = `!por-activar:${crypto.randomBytes(16).toString('hex')}`;
    const [u] = await conn.query(
      `INSERT INTO usuarios (nome, email, senha, tipo, ativo, ativada_em, criado_em)
       VALUES (?, ?, ?, ?, 1, NULL, NOW())`,
      [dados.nome, dados.email, senhaBloqueada, PERFIL]
    );
    const { link, minutos } = await links.criarLink(conn, { usuarioId: u.insertId, tipo: 'activacao', ip });
    await conn.commit();
    criado = { id: u.insertId, link, minutos };
  } catch (erro) {
    await conn.rollback().catch(() => {});
    if (erro.code === 'ER_DUP_ENTRY') throw new ErroFuncionario(409, 'Já existe uma conta com este e-mail');
    throw erro;
  } finally {
    conn.release();
  }

  const envio = await enviarActivacao({ email: dados.email, nome: dados.nome, link: criado.link, minutos: criado.minutos });
  return {
    funcionario: { id: criado.id, nome: dados.nome, email: dados.email },
    ...envio,
    ...(emailConfigurado() ? {} : { link_activacao: criado.link })
  };
};

const obter = async (id) => {
  const [[f]] = await pool.query('SELECT id, nome, email, tipo, ativo, ativada_em FROM usuarios WHERE id = ?', [id]);
  if (!f || f.tipo !== PERFIL) throw new ErroFuncionario(404, 'Funcionário não encontrado');
  return f;
};

const reenviarActivacao = async (id, { ip = null } = {}) => {
  const f = await obter(id);
  if (Number(f.ativo) === 0) throw new ErroFuncionario(409, 'O acesso deste funcionário está desactivado. Reactive-o primeiro.');
  if (f.ativada_em) throw new ErroFuncionario(409, 'Esta conta já está activada');
  const { link, minutos } = await links.criarLink(pool, { usuarioId: f.id, tipo: 'activacao', ip });
  const envio = await enviarActivacao({ email: f.email, nome: f.nome, link, minutos });
  return { ...envio, ...(emailConfigurado() ? {} : { link_activacao: link }) };
};

/** Desactiva ou reactiva o acesso. Ao desactivar, os links pendentes deixam de funcionar. */
const definirAcesso = async (id, activo) => {
  const f = await obter(id);
  await pool.query('UPDATE usuarios SET ativo = ?, atualizado_em = NOW() WHERE id = ?', [activo ? 1 : 0, f.id]);
  if (!activo) {
    await pool.query('UPDATE redefinicoes_senha SET usado_em = NOW() WHERE usuario_id = ? AND usado_em IS NULL', [f.id]);
  }
  return { id: f.id, ativo: activo ? 1 : 0 };
};

const listar = async ({ q = '', estado = '' } = {}) => {
  const onde = ['u.tipo = ?'];
  const params = [PERFIL];
  if (estado === 'activa') onde.push('u.ativo = 1 AND u.ativada_em IS NOT NULL AND u.bloqueado_em IS NULL');
  if (estado === 'por_activar') onde.push('u.ativo = 1 AND u.ativada_em IS NULL');
  if (estado === 'desactivada') onde.push('u.ativo = 0');
  const termo = String(q).trim();
  if (termo) {
    onde.push('(u.nome LIKE ? OR u.email LIKE ?)');
    params.push(`%${termo}%`, `%${termo}%`);
  }

  const [dados] = await pool.query(
    `SELECT u.id, u.nome, u.email, u.ativo, u.ativada_em, u.bloqueado_em, u.criado_em,
            (SELECT MAX(r.expira_em) FROM redefinicoes_senha r
              WHERE r.usuario_id = u.id AND r.tipo = 'activacao' AND r.usado_em IS NULL) AS activacao_expira_em
       FROM usuarios u
      WHERE ${onde.join(' AND ')}
      ORDER BY u.ativo DESC, u.nome`,
    params
  );
  const [[resumo]] = await pool.query(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(ativo = 1 AND ativada_em IS NOT NULL), 0) AS activas,
            COALESCE(SUM(ativo = 1 AND ativada_em IS NULL), 0) AS por_activar,
            COALESCE(SUM(ativo = 0), 0) AS desactivadas
       FROM usuarios WHERE tipo = ?`,
    [PERFIL]
  );

  return {
    dados: dados.map((f) => ({
      ...f,
      estado: Number(f.ativo) === 0 ? 'desactivada' : !f.ativada_em ? 'por_activar' : f.bloqueado_em ? 'bloqueada' : 'activa'
    })),
    resumo: {
      total: resumo.total,
      activas: Number(resumo.activas),
      por_activar: Number(resumo.por_activar),
      desactivadas: Number(resumo.desactivadas)
    }
  };
};

module.exports = { ErroFuncionario, criar, listar, reenviarActivacao, definirAcesso };
