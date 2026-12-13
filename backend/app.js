/**
 * Aplicação Express (rotas e middlewares), sem arrancar o servidor.
 * Separada do server.js para os testes automáticos poderem usá-la directamente.
 */
const express = require('express');
const cors = require('cors');
require('dotenv').config();

const authRoutes = require('./routes/auth');
const alunoRoutes = require('./routes/alunos');
const pagamentoRoutes = require('./routes/pagamentos');
const cursoRoutes = require('./routes/cursos');
const adminRoutes = require('./routes/admin');
const adminPropinaRoutes = require('./routes/admin-propinas');
const carteiraRoutes = require('./routes/carteira');
const tesourariaRoutes = require('./routes/tesouraria');
const estudanteRoutes = require('./routes/estudantes');
const funcionarioRoutes = require('./routes/funcionarios');

const app = express();

// Content-Disposition exposto para o frontend saber o nome do recibo descarregado
app.use(cors({ exposedHeaders: ['Content-Disposition'] }));
app.use(express.json());

// Rotas
app.use('/api/auth', authRoutes);
app.use('/api/alunos', alunoRoutes);
app.use('/api/pagamentos', pagamentoRoutes);
app.use('/api/cursos', cursoRoutes);
// Registo de estudantes pelo administrador (antes de /api/admin)
app.use('/api/admin/estudantes', estudanteRoutes);
app.use('/api/admin/funcionarios', funcionarioRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admin', adminPropinaRoutes);
app.use('/api/carteira', carteiraRoutes);
app.use('/api/tesouraria', tesourariaRoutes);

// Rota de teste
app.get('/', (req, res) => {
  res.json({ message: 'API ISPEKA - Instituto Superior Politécnico Kalandula de Angola' });
});

// Rotas da API que não existem: 404 em JSON
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'Recurso não encontrado' });
});

module.exports = app;
