/**
 * Links de uso único enviados por e-mail:
 *  - 'redefinicao'  "Recuperar senha"        válido 30 minutos
 *  - 'activacao'    conta criada pelo admin   válido 72 horas
 *
 * Só o hash (SHA-256) do token é guardado; o token em claro só existe no e-mail.
 * Pedir um link novo invalida os anteriores dessa conta.
 */
const crypto = require('crypto');

const VALIDADE_MIN = { redefinicao: 30, activacao: 72 * 60 };
const CAMINHO = { redefinicao: '/redefinir-senha', activacao: '/activar-conta' };

const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

/**
 * Cria um link novo (dentro da transacção/ligação dada) e devolve { token, link, minutos }.
 */
const criarLink = async (conn, { usuarioId, tipo = 'redefinicao', ip = null }) => {
  if (!VALIDADE_MIN[tipo]) throw new Error(`Tipo de link desconhecido: ${tipo}`);

  // Um único link válido de cada vez
  await conn.query('UPDATE redefinicoes_senha SET usado_em = NOW() WHERE usuario_id = ? AND usado_em IS NULL', [
    usuarioId
  ]);

  const token = crypto.randomBytes(32).toString('base64url');
  await conn.query(
    `INSERT INTO redefinicoes_senha (usuario_id, tipo, token_hash, expira_em, ip)
     VALUES (?, ?, ?, NOW() + INTERVAL ? MINUTE, ?)`,
    [usuarioId, tipo, hashToken(token), VALIDADE_MIN[tipo], ip]
  );

  const base = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
  return { token, link: `${base}${CAMINHO[tipo]}?token=${token}`, minutos: VALIDADE_MIN[tipo] };
};

module.exports = { VALIDADE_MIN, hashToken, criarLink };
