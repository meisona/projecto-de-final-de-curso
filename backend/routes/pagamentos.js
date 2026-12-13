const express = require('express');
const pool = require('../config/database');
const auth = require('../middleware/auth');

const router = express.Router();

const { calcularValoresPropina, deCentimos, pagarPropinas, responderErro } = require('../services/carteira');
const { enviarRecibo } = require('../services/recibo');

// Middleware para verificar se é aluno (admin e tesoureiro não têm propinas)
const isAluno = (req, res, next) => {
  if (req.user.tipo !== 'aluno') {
    return res.status(403).json({ message: 'Apenas alunos têm propinas' });
  }
  next();
};

// Verifica e aplica multa (15% após a data de vencimento).
// A regra está em services/carteira.js para ser a mesma usada no pagamento.
const verificarMulta = async (propina) => {
  const calc = calcularValoresPropina(propina);
  const multa = deCentimos(calc.multaC);
  const valorTotal = deCentimos(calc.totalC);

  const mudou =
    calc.status !== propina.status ||
    multa !== deCentimos(Math.round((parseFloat(propina.multa) || 0) * 100)) ||
    valorTotal !== deCentimos(Math.round((parseFloat(propina.valor_total) || 0) * 100));

  if (mudou && propina.status !== 'pago') {
    await pool.query(
      'UPDATE propinas SET multa = ?, valor_total = ?, status = ?, tem_multa = ? WHERE id = ?',
      [multa, valorTotal, calc.status, calc.tem_multa, propina.id]
    );
  }

  return {
    ...propina,
    valor: deCentimos(calc.valorC),
    multa,
    valor_total: valorTotal,
    status: calc.status,
    tem_multa: calc.tem_multa
  };
};

// Obter propinas do aluno (com verificação de multas)
router.get('/minhas-propinas', auth, isAluno, async (req, res) => {
  try {
    const [aluno] = await pool.query(
      'SELECT id FROM alunos WHERE usuario_id = ?',
      [req.user.id]
    );

    if (aluno.length === 0) {
      return res.status(404).json({ message: 'Aluno não encontrado' });
    }

    const [propinas] = await pool.query(
      `SELECT p.*, 
        CASE 
          WHEN p.status = 'pendente' THEN 'Pendente'
          WHEN p.status = 'pago' THEN 'Pago'
          WHEN p.status = 'atrasado' THEN 'Atrasado'
        END as status_texto
       FROM propinas p 
       WHERE p.aluno_id = ? 
       ORDER BY p.ano_letivo DESC, p.mes`,
      [aluno[0].id]
    );

    // Verificar e aplicar multas automaticamente
    const propinasAtualizadas = [];
    for (const propina of propinas) {
      const propinaAtualizada = await verificarMulta(propina);
      propinasAtualizadas.push(propinaAtualizada);
    }

    res.json(propinasAtualizadas);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// Efetuar pagamento de uma propina.
// Desde o módulo de tesouraria, o pagamento é sempre debitado da carteira digital
// (equivale a POST /api/carteira/pagar com uma única propina).
router.post('/pagar', auth, isAluno, async (req, res) => {
  try {
    const resultado = await pagarPropinas(req.user.id, [req.body.propina_id]);
    const pago = resultado.pagamentos[0];
    res.json({
      message: 'Pagamento realizado com sucesso',
      pagamento_id: pago.pagamento_id,
      valor_pago: pago.total,
      multa_aplicada: pago.multa,
      saldo_atual: resultado.saldo_atual
    });
  } catch (error) {
    responderErro(res, error);
  }
});

// Histórico de pagamentos
router.get('/historico', auth, isAluno, async (req, res) => {
  try {
    const [aluno] = await pool.query(
      'SELECT id FROM alunos WHERE usuario_id = ?',
      [req.user.id]
    );

    if (aluno.length === 0) {
      return res.status(404).json({ message: 'Aluno não encontrado' });
    }

    const [pagamentos] = await pool.query(
      `SELECT pg.*, p.mes, p.ano_letivo, p.descricao, p.multa, p.tem_multa
       FROM pagamentos pg
       JOIN propinas p ON pg.propina_id = p.id
       WHERE p.aluno_id = ?
       ORDER BY pg.data_pagamento DESC`,
      [aluno[0].id]
    );

    res.json(pagamentos);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// Resumo financeiro do aluno
router.get('/resumo', auth, isAluno, async (req, res) => {
  try {
    const [aluno] = await pool.query(
      'SELECT id FROM alunos WHERE usuario_id = ?',
      [req.user.id]
    );

    if (aluno.length === 0) {
      return res.status(404).json({ message: 'Aluno não encontrado' });
    }

    const [resumo] = await pool.query(
      `SELECT 
        COUNT(*) as total_propinas,
        SUM(CASE WHEN status = 'pago' THEN 1 ELSE 0 END) as propinas_pagas,
        SUM(CASE WHEN status = 'pendente' THEN 1 ELSE 0 END) as propinas_pendentes,
        SUM(CASE WHEN status = 'atrasado' THEN 1 ELSE 0 END) as propinas_atrasadas,
        SUM(CASE WHEN status != 'pago' THEN valor_total ELSE 0 END) as valor_em_divida,
        SUM(CASE WHEN status = 'pago' THEN valor_total ELSE 0 END) as valor_pago,
        SUM(CASE WHEN status != 'pago' THEN multa ELSE 0 END) as total_multas
       FROM propinas WHERE aluno_id = ?`,
      [aluno[0].id]
    );

    res.json(resumo[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// Recibo de um ou vários pagamentos num só PDF (apenas pagamentos confirmados do próprio aluno)
//   GET /api/pagamentos/recibo?ids=12,13,14
router.get('/recibo', auth, isAluno, (req, res) =>
  enviarRecibo(res, req.query.ids, { usuarioId: req.user.id })
);

// Recibo de um pagamento (mantido por compatibilidade)
router.get('/:id/recibo', auth, isAluno, (req, res) =>
  enviarRecibo(res, req.params.id, { usuarioId: req.user.id })
);

module.exports = router;
