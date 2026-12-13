const express = require('express');
const pool = require('../config/database');

const router = express.Router();

// Listar todos os cursos
router.get('/', async (req, res) => {
  try {
    const [cursos] = await pool.query(
      'SELECT * FROM cursos ORDER BY nome'
    );

    res.json(cursos);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

module.exports = router;

