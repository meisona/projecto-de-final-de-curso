/**
 * Gestão de estudantes pelo administrador.
 *
 *   GET  /api/admin/estudantes?q=&curso_id=&estado=activa|por_activar|bloqueada&page=&limit=
 *   GET  /api/admin/estudantes/proximo-numero           número que será atribuído
 *   POST /api/admin/estudantes                          registar um estudante (número automático)
 *   POST /api/admin/estudantes/importar                 registar vários (texto CSV)
 *   POST /api/admin/estudantes/:id/reenviar-activacao   novo link de activação
 */
const express = require('express');
const auth = require('../middleware/auth');
const { permitir } = require('../middleware/roles');
const estudantes = require('../services/estudantes');

const router = express.Router();
router.use(auth, permitir('admin'));

const responderErro = (res, error) => {
  if (error instanceof estudantes.ErroEstudante) {
    return res.status(error.status).json({ message: error.message, erros: error.erros });
  }
  console.error(error);
  return res.status(500).json({ message: 'Erro no servidor' });
};

router.get('/', async (req, res) => {
  try {
    res.json(await estudantes.listar(req.query));
  } catch (error) {
    responderErro(res, error);
  }
});

// Número que será atribuído ao próximo estudante (para mostrar no formulário)
router.get('/proximo-numero', async (req, res) => {
  try {
    res.json({ numero: await estudantes.proximoNumero() });
  } catch (error) {
    responderErro(res, error);
  }
});

router.post('/', async (req, res) => {
  try {
    res.status(201).json(await estudantes.criar(req.body || {}, { ip: req.ip }));
  } catch (error) {
    responderErro(res, error);
  }
});

router.post('/importar', async (req, res) => {
  try {
    res.status(201).json(await estudantes.importar(req.body?.texto, { ip: req.ip }));
  } catch (error) {
    responderErro(res, error);
  }
});

router.post('/:id/reenviar-activacao', async (req, res) => {
  try {
    res.json(await estudantes.reenviarActivacao(Number(req.params.id), { ip: req.ip }));
  } catch (error) {
    responderErro(res, error);
  }
});

module.exports = router;
