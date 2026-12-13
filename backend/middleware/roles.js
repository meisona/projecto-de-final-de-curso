/**
 * Restringe uma rota a um ou mais perfis de utilizador.
 * Usar sempre depois do middleware `auth`.
 *
 *   router.get('/x', auth, permitir('tesoureiro', 'admin'), handler)
 */
const permitir = (...tipos) => (req, res, next) => {
  if (!req.user || !tipos.includes(req.user.tipo)) {
    return res.status(403).json({ message: 'Acesso negado para o seu perfil.' });
  }
  next();
};

module.exports = { permitir };
