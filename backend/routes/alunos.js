const express = require('express');
const pool = require('../config/database');
const auth = require('../middleware/auth');
const { permitir } = require('../middleware/roles');
const { validarDadosPessoais } = require('../services/validacao');

const router = express.Router();

// Obter perfil do aluno
router.get('/perfil', auth, async (req, res) => {
  try {
    const [alunos] = await pool.query(
      `SELECT a.*, u.nome, u.email, c.nome as curso_nome 
       FROM alunos a 
       JOIN usuarios u ON a.usuario_id = u.id 
       LEFT JOIN cursos c ON a.curso_id = c.id 
       WHERE a.usuario_id = ?`,
      [req.user.id]
    );

    if (alunos.length === 0) {
      return res.status(404).json({ message: 'Aluno não encontrado' });
    }

    res.json(alunos[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// Actualizar dados pessoais do próprio aluno.
// Editáveis: nome, e-mail, telefone, endereço e período.
// Matrícula, curso, BI e anos só podem ser alterados pela secretaria.
router.put('/perfil', auth, permitir('aluno'), async (req, res) => {
  const { erros, dados } = validarDadosPessoais(req.body);
  if (Object.keys(erros).length > 0) {
    return res.status(400).json({ message: Object.values(erros)[0], erros });
  }

  const conn = await pool.getConnection();
  try {
    const [emailUsado] = await conn.query('SELECT id FROM usuarios WHERE email = ? AND id <> ?', [
      dados.email,
      req.user.id
    ]);
    if (emailUsado.length > 0) {
      return res.status(400).json({ message: 'Este e-mail já está a ser usado por outra conta', erros: { email: 'E-mail já registado' } });
    }

    await conn.beginTransaction();
    await conn.query('UPDATE usuarios SET nome = ?, email = ?, atualizado_em = NOW() WHERE id = ?', [
      dados.nome,
      dados.email,
      req.user.id
    ]);
    await conn.query('UPDATE alunos SET telefone = ?, endereco = ?, periodo = ? WHERE usuario_id = ?', [
      dados.telefone,
      dados.endereco,
      dados.periodo,
      req.user.id
    ]);
    await conn.commit();

    const [alunos] = await conn.query(
      `SELECT a.*, u.nome, u.email, c.nome as curso_nome
       FROM alunos a
       JOIN usuarios u ON a.usuario_id = u.id
       LEFT JOIN cursos c ON a.curso_id = c.id
       WHERE a.usuario_id = ?`,
      [req.user.id]
    );

    res.json({ message: 'Dados actualizados com sucesso', aluno: alunos[0] });
  } catch (error) {
    await conn.rollback().catch(() => {});
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  } finally {
    conn.release();
  }
});

// Listar todos os alunos (admin)
router.get('/', auth, async (req, res) => {
  try {
    if (req.user.tipo !== 'admin') {
      return res.status(403).json({ message: 'Acesso negado' });
    }

    const [alunos] = await pool.query(
      `SELECT a.*, u.nome, u.email, c.nome as curso_nome 
       FROM alunos a 
       JOIN usuarios u ON a.usuario_id = u.id 
       LEFT JOIN cursos c ON a.curso_id = c.id`
    );

    res.json(alunos);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

module.exports = router;

