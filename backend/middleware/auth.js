const jwt = require('jsonwebtoken');
const pool = require('../config/database');

/**
 * Verifica o token da sessão e confirma que a conta continua activa.
 * Assim, quando o administrador desactiva um funcionário, o acesso termina de imediato
 * (e não só quando o token expirar).
 */
module.exports = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) {
    return res.status(401).json({ message: 'Acesso negado. Token não fornecido.' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Token inválido.' });
  }

  try {
    const [[conta]] = await pool.query('SELECT ativo FROM usuarios WHERE id = ?', [decoded.id]);
    if (!conta || Number(conta.ativo) === 0) {
      return res.status(401).json({ codigo: 'SESSAO_TERMINADA', message: 'A sua sessão terminou. O acesso a esta conta foi desactivado.' });
    }
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Erro no servidor' });
  }

  req.user = decoded;
  next();
};
