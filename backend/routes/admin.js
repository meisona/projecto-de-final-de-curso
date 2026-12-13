const express = require('express');
const pool = require('../config/database');
const auth = require('../middleware/auth');
const { calcularValoresPropina, deCentimos } = require('../services/carteira');

const router = express.Router();

// Middleware para verificar se é admin
const isAdmin = (req, res, next) => {
  if (req.user.tipo !== 'admin') {
    return res.status(403).json({ message: 'Acesso restrito a administradores' });
  }
  next();
};

// Dashboard do admin - Resumo geral
router.get('/dashboard', auth, isAdmin, async (req, res) => {
  try {
    // Total de alunos
    const [totalAlunos] = await pool.query('SELECT COUNT(*) as total FROM alunos');
    
    // Total de cursos
    const [totalCursos] = await pool.query('SELECT COUNT(*) as total FROM cursos WHERE ativo = 1');
    
    // Propinas pendentes e atrasadas
    const [propinasPendentes] = await pool.query(
      `SELECT COUNT(*) as total, SUM(valor_total) as valor 
       FROM propinas WHERE status IN ('pendente', 'atrasado')`
    );
    
    // Propinas pagas este mês
    const [propinasPagas] = await pool.query(
      `SELECT COUNT(*) as total, SUM(valor_total) as valor 
       FROM propinas WHERE status = 'pago' 
       AND MONTH(data_pagamento) = MONTH(CURRENT_DATE()) 
       AND YEAR(data_pagamento) = YEAR(CURRENT_DATE())`
    );

    res.json({
      totalAlunos: totalAlunos[0].total,
      totalCursos: totalCursos[0].total,
      propinasPendentes: propinasPendentes[0].total || 0,
      valorPendente: propinasPendentes[0].valor || 0,
      propinasPagasMes: propinasPagas[0].total || 0,
      valorRecebidoMes: propinasPagas[0].valor || 0
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// Listar propinas pendentes por curso
router.get('/propinas-pendentes', auth, isAdmin, async (req, res) => {
  try {
    const { curso_id } = req.query;
    
    let query = `
      SELECT 
        p.id,
        p.descricao,
        p.mes,
        p.ano_letivo,
        p.valor,
        p.multa,
        p.valor_total,
        p.data_vencimento,
        p.status,
        p.tem_multa,
        u.nome as aluno_nome,
        a.numero_matricula,
        c.nome as curso_nome,
        c.id as curso_id
      FROM propinas p
      JOIN alunos a ON p.aluno_id = a.id
      JOIN usuarios u ON a.usuario_id = u.id
      LEFT JOIN cursos c ON a.curso_id = c.id
      WHERE p.status IN ('pendente', 'atrasado') AND p.ativo = 1
    `;
    
    const params = [];
    if (curso_id) {
      query += ' AND a.curso_id = ?';
      params.push(curso_id);
    }
    
    query += ' ORDER BY p.data_vencimento, c.nome, u.nome';

    const [propinas] = await pool.query(query, params);
    // Estado e valores efectivos HOJE: uma propina vencida aparece como atrasada, com a multa
    // de 15% que será cobrada, mesmo que ainda ninguém tenha corrido "aplicar multas"
    const hoje = new Date();
    res.json(
      propinas.map((p) => {
        const calc = calcularValoresPropina(p, hoje);
        return {
          ...p,
          status: calc.status,
          tem_multa: calc.tem_multa,
          multa: deCentimos(calc.multaC),
          valor_total: deCentimos(calc.totalC)
        };
      })
    );
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// Resumo de propinas por curso
router.get('/resumo-cursos', auth, isAdmin, async (req, res) => {
  try {
    const [resumo] = await pool.query(`
      SELECT 
        c.id,
        c.nome as curso,
        COUNT(DISTINCT a.id) as total_alunos,
        SUM(CASE WHEN p.status = 'pendente' THEN 1 ELSE 0 END) as propinas_pendentes,
        SUM(CASE WHEN p.status = 'atrasado' THEN 1 ELSE 0 END) as propinas_atrasadas,
        SUM(CASE WHEN p.status IN ('pendente', 'atrasado') THEN p.valor_total ELSE 0 END) as valor_pendente,
        SUM(CASE WHEN p.status = 'pago' THEN p.valor_total ELSE 0 END) as valor_recebido
      FROM cursos c
      LEFT JOIN alunos a ON a.curso_id = c.id
      LEFT JOIN propinas p ON p.aluno_id = a.id
      WHERE c.ativo = 1
      GROUP BY c.id, c.nome
      ORDER BY c.nome
    `);
    res.json(resumo);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// Atualizar propinas atrasadas (aplicar multa de 15%)
router.post('/aplicar-multas', auth, isAdmin, async (req, res) => {
  try {
    // Buscar propinas pendentes que passaram do dia 10
    const [propinasAtrasadas] = await pool.query(`
      SELECT id, valor FROM propinas 
      WHERE status = 'pendente' 
      AND tem_multa = 0
      AND data_vencimento < CURRENT_DATE()
    `);

    let atualizadas = 0;
    for (const propina of propinasAtrasadas) {
      const multa = propina.valor * 0.15;
      const valorTotal = propina.valor + multa;
      
      await pool.query(
        `UPDATE propinas 
         SET multa = ?, valor_total = ?, status = 'atrasado', tem_multa = 1 
         WHERE id = ?`,
        [multa, valorTotal, propina.id]
      );
      atualizadas++;
    }

    res.json({ 
      message: `${atualizadas} propinas atualizadas com multa de 15%`,
      atualizadas 
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// Listar todos os alunos com status de pagamento
router.get('/alunos', auth, isAdmin, async (req, res) => {
  try {
    const { curso_id } = req.query;
    
    let query = `
      SELECT 
        a.id,
        a.numero_matricula,
        u.nome,
        u.email,
        a.telefone,
        c.nome as curso_nome,
        c.id as curso_id,
        a.ano_atual,
        (SELECT COUNT(*) FROM propinas WHERE aluno_id = a.id AND status IN ('pendente', 'atrasado')) as propinas_pendentes,
        (SELECT SUM(valor_total) FROM propinas WHERE aluno_id = a.id AND status IN ('pendente', 'atrasado')) as valor_em_divida
      FROM alunos a
      JOIN usuarios u ON a.usuario_id = u.id
      LEFT JOIN cursos c ON a.curso_id = c.id
    `;
    
    const params = [];
    if (curso_id) {
      query += ' WHERE a.curso_id = ?';
      params.push(curso_id);
    }
    
    query += ' ORDER BY c.nome, u.nome';
    
    const [alunos] = await pool.query(query, params);
    res.json(alunos);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// Listar todos os pagamentos de todos os estudantes
router.get('/pagamentos', auth, isAdmin, async (req, res) => {
  try {
    const { status, curso_id, aluno_id, data_inicio, data_fim } = req.query;
    
    let query = `
      SELECT 
        pg.id,
        pg.propina_id,
        pg.valor,
        pg.metodo_pagamento,
        pg.referencia,
        pg.comprovante,
        pg.data_pagamento,
        pg.status as pagamento_status,
        pg.observacoes,
        p.descricao,
        p.mes,
        p.ano_letivo,
        p.multa,
        p.valor_total,
        p.data_vencimento,
        p.status as propina_status,
        p.tem_multa,
        a.id as aluno_id,
        a.numero_matricula,
        u.nome as aluno_nome,
        u.email as aluno_email,
        c.nome as curso_nome,
        c.id as curso_id
      FROM pagamentos pg
      JOIN propinas p ON pg.propina_id = p.id
      JOIN alunos a ON p.aluno_id = a.id
      JOIN usuarios u ON a.usuario_id = u.id
      LEFT JOIN cursos c ON a.curso_id = c.id
      WHERE 1=1
    `;
    
    const params = [];
    
    if (status) {
      query += ' AND pg.status = ?';
      params.push(status);
    }
    
    if (curso_id) {
      query += ' AND a.curso_id = ?';
      params.push(curso_id);
    }
    
    if (aluno_id) {
      query += ' AND a.id = ?';
      params.push(aluno_id);
    }
    
    if (data_inicio) {
      query += ' AND DATE(pg.data_pagamento) >= ?';
      params.push(data_inicio);
    }
    
    if (data_fim) {
      query += ' AND DATE(pg.data_pagamento) <= ?';
      params.push(data_fim);
    }
    
    query += ' ORDER BY pg.data_pagamento DESC';
    
    const [pagamentos] = await pool.query(query, params);
    res.json(pagamentos);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// Obter detalhes de pagamento de um estudante específico
router.get('/pagamentos/aluno/:aluno_id', auth, isAdmin, async (req, res) => {
  try {
    const { aluno_id } = req.params;
    
    const [pagamentos] = await pool.query(
      `SELECT 
         pg.id,
         pg.propina_id,
         pg.valor,
         pg.metodo_pagamento,
         pg.referencia,
         pg.comprovante,
         pg.data_pagamento,
         pg.status as pagamento_status,
         pg.observacoes,
         p.descricao,
         p.mes,
         p.ano_letivo,
         p.multa,
         p.valor_total,
         p.data_vencimento,
         p.status as propina_status,
         p.tem_multa
       FROM pagamentos pg
       JOIN propinas p ON pg.propina_id = p.id
       WHERE p.aluno_id = ?
       ORDER BY pg.data_pagamento DESC`,
      [aluno_id]
    );
    
    res.json(pagamentos);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// Estatísticas de pagamentos
router.get('/pagamentos/stats', auth, isAdmin, async (req, res) => {
  try {
    const [stats] = await pool.query(`
      SELECT 
        COUNT(*) as total_pagamentos,
        COUNT(DISTINCT p.aluno_id) as total_alunos_com_pagamento,
        SUM(pg.valor) as valor_total_recebido,
        AVG(pg.valor) as valor_medio_pagamento,
        COUNT(CASE WHEN pg.status = 'confirmado' THEN 1 END) as pagamentos_confirmados,
        COUNT(CASE WHEN pg.status = 'pendente' THEN 1 END) as pagamentos_pendentes,
        DATE_FORMAT(MAX(pg.data_pagamento), '%Y-%m-%d') as ultimo_pagamento
      FROM pagamentos pg
      JOIN propinas p ON pg.propina_id = p.id
    `);
    
    res.json(stats[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// ---------------------------------------------------------------------------
// Contas bloqueadas (3 tentativas de login falhadas)
// ---------------------------------------------------------------------------
router.get('/usuarios-bloqueados', auth, isAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.nome, u.email, u.tipo, u.bloqueado_em, a.numero_matricula
       FROM usuarios u
       LEFT JOIN alunos a ON a.usuario_id = u.id
       WHERE u.bloqueado_em IS NOT NULL
       ORDER BY u.bloqueado_em DESC`
    );
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

router.post('/usuarios/:id/desbloquear', auth, isAdmin, async (req, res) => {
  try {
    const [resultado] = await pool.query(
      'UPDATE usuarios SET bloqueado_em = NULL, tentativas_falhadas = 0 WHERE id = ? AND bloqueado_em IS NOT NULL',
      [req.params.id]
    );
    if (resultado.affectedRows === 0) {
      return res.status(404).json({ message: 'Conta não encontrada ou não está bloqueada' });
    }
    res.json({ message: 'Conta desbloqueada. O utilizador pode voltar a entrar com a senha actual.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

module.exports = router;
