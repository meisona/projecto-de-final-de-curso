const express = require('express');
const pool = require('../config/database');
const auth = require('../middleware/auth');
const propinas = require('../services/propinas');

const router = express.Router();

// Middleware para verificar se é admin
const isAdmin = (req, res, next) => {
  if (req.user.tipo !== 'admin') {
    return res.status(403).json({ message: 'Acesso negado. Apenas administradores.' });
  }
  next();
};

// Obter todas as propinas agrupadas
router.get('/propinas', auth, isAdmin, async (req, res) => {
  try {
    const [propinas] = await pool.query(`
      SELECT 
        p.id,
        p.mes,
        p.ano_letivo,
        p.descricao,
        p.valor,
        p.data_vencimento,
        p.ativo,
        COUNT(DISTINCT p.aluno_id) as total_alunos
      FROM propinas p
      GROUP BY p.mes, p.ano_letivo, p.descricao, p.valor, p.data_vencimento, p.ativo
      ORDER BY p.ano_letivo DESC, p.mes ASC
    `);
    
    res.json(propinas);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// Ativar/Desativar propina
router.patch('/propinas/:id/toggle', auth, isAdmin, async (req, res) => {
  try {
    const { ativo } = req.body;
    
    // Atualizar todas as propinas com mesmo mês/ano
    const [propina] = await pool.query(
      'SELECT mes, ano_letivo FROM propinas WHERE id = ?',
      [req.params.id]
    );
    
    if (propina.length === 0) {
      return res.status(404).json({ message: 'Propina não encontrada' });
    }
    
    await pool.query(
      'UPDATE propinas SET ativo = ? WHERE mes = ? AND ano_letivo = ?',
      [ativo ? 1 : 0, propina[0].mes, propina[0].ano_letivo]
    );
    
    res.json({ 
      message: ativo ? 'Propina ativada' : 'Propina desativada'
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// Gerar as propinas em falta de um ano lectivo (Outubro a Julho), para todos ou para um curso.
//   POST /api/admin/propinas/gerar  { ano_inicio, desde?, ate?, curso_id?, simular? }
// Com simular: true só devolve quantas seriam criadas. Nunca cria propinas repetidas.
router.post('/propinas/gerar', auth, isAdmin, async (req, res) => {
  try {
    const { ano_inicio: anoInicio, desde, ate, curso_id: cursoId, simular } = req.body || {};
    const resultado = await propinas.gerar({
      anoInicio,
      desde,
      ate,
      cursoId: cursoId ? Number(cursoId) : null,
      simular: Boolean(simular)
    });
    res.status(simular ? 200 : 201).json(resultado);
  } catch (error) {
    if (error instanceof propinas.ErroPropinas) return res.status(error.status).json({ message: error.message });
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

module.exports = router;
