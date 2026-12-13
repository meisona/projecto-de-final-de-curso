/**
 * Funcionários da tesouraria (só o administrador).
 *
 *   GET   /api/admin/funcionarios?q=&estado=activa|por_activar|desactivada
 *   POST  /api/admin/funcionarios                         { nome, email, telefone? }
 *   POST  /api/admin/funcionarios/:id/reenviar-activacao
 *   PATCH /api/admin/funcionarios/:id/acesso              { ativo: true|false }
 */
const express = require('express');
const auth = require('../middleware/auth');
const { permitir } = require('../middleware/roles');
const funcionarios = require('../services/funcionarios');

const router = express.Router();
router.use(auth, permitir('admin'));

const responderErro = (res, error) => {
  if (error instanceof funcionarios.ErroFuncionario) {
    return res.status(error.status).json({ message: error.message, erros: error.erros });
  }
  console.error(error);
  return res.status(500).json({ message: 'Erro no servidor' });
};

router.get('/', async (req, res) => {
  try {
    res.json(await funcionarios.listar(req.query));
  } catch (error) {
    responderErro(res, error);
  }
});

router.post('/', async (req, res) => {
  try {
    res.status(201).json(await funcionarios.criar(req.body || {}, { ip: req.ip }));
  } catch (error) {
    responderErro(res, error);
  }
});

router.post('/:id/reenviar-activacao', async (req, res) => {
  try {
    res.json(await funcionarios.reenviarActivacao(Number(req.params.id), { ip: req.ip }));
  } catch (error) {
    responderErro(res, error);
  }
});

router.patch('/:id/acesso', async (req, res) => {
  try {
    if (typeof req.body?.ativo !== 'boolean') {
      return res.status(400).json({ message: 'Indique ativo: true ou false' });
    }
    const r = await funcionarios.definirAcesso(Number(req.params.id), req.body.ativo);
    res.json({ ...r, message: req.body.ativo ? 'Acesso reactivado' : 'Acesso desactivado' });
  } catch (error) {
    responderErro(res, error);
  }
});

module.exports = router;
