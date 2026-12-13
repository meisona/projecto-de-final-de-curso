const express = require('express');
const auth = require('../middleware/auth');
const { permitir } = require('../middleware/roles');
const carteira = require('../services/carteira');

const router = express.Router();

// Todas as rotas da carteira são exclusivas do aluno
router.use(auth, permitir('aluno'));

// Saldo da carteira
router.get('/', async (req, res) => {
  try {
    res.json(await carteira.consultarCarteira(req.user.id));
  } catch (error) {
    carteira.responderErro(res, error);
  }
});

// Extracto de movimentos (?page=1&limit=20)
router.get('/movimentos', async (req, res) => {
  try {
    res.json(await carteira.listarMovimentosAluno(req.user.id, req.query));
  } catch (error) {
    carteira.responderErro(res, error);
  }
});

// Carregar a carteira (instantâneo / simulado)
router.post('/carregar', async (req, res) => {
  try {
    const resultado = await carteira.carregarCarteira(req.user.id, req.body);
    res.status(201).json({ message: 'Carteira carregada com sucesso', ...resultado });
  } catch (error) {
    carteira.responderErro(res, error);
  }
});

// Pagar uma ou várias propinas com o saldo da carteira
// body: { propina_ids: [1, 2, 3] }
router.post('/pagar', async (req, res) => {
  try {
    const resultado = await carteira.pagarPropinas(req.user.id, req.body.propina_ids);
    res.status(201).json({
      message:
        resultado.quantidade === 1
          ? 'Propina paga com sucesso'
          : `${resultado.quantidade} propinas pagas com sucesso`,
      ...resultado
    });
  } catch (error) {
    carteira.responderErro(res, error);
  }
});

module.exports = router;
