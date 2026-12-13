const express = require('express');
const pool = require('../config/database');
const auth = require('../middleware/auth');
const { permitir } = require('../middleware/roles');
const { enviarRecibo } = require('../services/recibo');
const notificacoes = require('../services/notificacoes');
const relatorio = require('../services/relatorioPagamentos');

const router = express.Router();

// Tesouraria: acessível ao tesoureiro e ao administrador
router.use(auth, permitir('tesoureiro', 'admin'));

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;

const paginacao = (query, limitePadrao = 20) => {
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || limitePadrao, 1), 200);
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  return { limit, page, offset: (page - 1) * limit };
};

const JOIN_MOVIMENTOS = `
  FROM movimentos_carteira m
  JOIN carteiras c ON c.id = m.carteira_id
  JOIN alunos a ON a.id = c.aluno_id
  JOIN usuarios u ON u.id = a.usuario_id
  LEFT JOIN cursos cu ON cu.id = a.curso_id`;

const COLUNAS_MOVIMENTO = `
  m.id, m.tipo, m.categoria, m.valor, m.saldo_anterior, m.saldo_posterior,
  m.metodo, m.referencia, m.lote, m.descricao, m.propina_id, m.pagamento_id, m.criado_em,
  a.id AS aluno_id, a.numero_matricula, u.nome AS aluno_nome, cu.nome AS curso_nome`;

// ---------------------------------------------------------------------------
// Resumo / painel da tesouraria
// ---------------------------------------------------------------------------
router.get('/resumo', async (req, res) => {
  try {
    const [[carteiras]] = await pool.query(
      `SELECT COUNT(*) AS total_carteiras,
              COALESCE(SUM(saldo), 0) AS saldo_total,
              COALESCE(SUM(saldo > 0), 0) AS carteiras_com_saldo
       FROM carteiras`
    );

    const porCategoria = async (desde) => {
      const [rows] = await pool.query(
        `SELECT categoria, COUNT(*) AS quantidade, COALESCE(SUM(valor), 0) AS total
         FROM movimentos_carteira WHERE criado_em >= ${desde}
         GROUP BY categoria`
      );
      const vazio = { quantidade: 0, total: 0 };
      const mapa = Object.fromEntries(
        rows.map((r) => [r.categoria, { quantidade: Number(r.quantidade), total: Number(r.total) }])
      );
      return {
        carregamentos: mapa.carregamento || vazio,
        pagamentos: mapa.pagamento_propina || vazio
      };
    };

    const hoje = await porCategoria('CURDATE()');
    const mes = await porCategoria("DATE_FORMAT(CURDATE(), '%Y-%m-01')");

    const [porMetodo] = await pool.query(
      `SELECT metodo, COUNT(*) AS quantidade, COALESCE(SUM(valor), 0) AS total
       FROM movimentos_carteira
       WHERE categoria = 'carregamento' AND criado_em >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
       GROUP BY metodo ORDER BY total DESC`
    );

    const [ultimosDias] = await pool.query(
      `SELECT DATE_FORMAT(criado_em, '%Y-%m-%d') AS dia,
              COALESCE(SUM(CASE WHEN categoria = 'carregamento' THEN valor END), 0) AS carregado,
              COALESCE(SUM(CASE WHEN categoria = 'pagamento_propina' THEN valor END), 0) AS pago
       FROM movimentos_carteira
       WHERE criado_em >= CURDATE() - INTERVAL 13 DAY
       GROUP BY dia ORDER BY dia`
    );

    // Conferência: o saldo de cada carteira tem de bater com créditos - débitos
    const [[conferencia]] = await pool.query(
      `SELECT COUNT(*) AS divergentes FROM (
         SELECT c.id
         FROM carteiras c
         LEFT JOIN movimentos_carteira m ON m.carteira_id = c.id
         GROUP BY c.id, c.saldo
         HAVING ROUND(c.saldo, 2) <> ROUND(COALESCE(SUM(CASE WHEN m.tipo = 'credito' THEN m.valor ELSE -m.valor END), 0), 2)
       ) x`
    );

    const [ultimosMovimentos] = await pool.query(
      `SELECT ${COLUNAS_MOVIMENTO} ${JOIN_MOVIMENTOS}
       ORDER BY m.criado_em DESC, m.id DESC LIMIT 8`
    );

    res.json({
      carteiras: {
        total: Number(carteiras.total_carteiras),
        com_saldo: Number(carteiras.carteiras_com_saldo),
        saldo_total: Number(carteiras.saldo_total)
      },
      hoje,
      mes,
      carregamentos_por_metodo: porMetodo.map((r) => ({
        metodo: r.metodo,
        quantidade: Number(r.quantidade),
        total: Number(r.total)
      })),
      ultimos_dias: ultimosDias.map((r) => ({
        dia: r.dia,
        carregado: Number(r.carregado),
        pago: Number(r.pago)
      })),
      carteiras_com_divergencia: Number(conferencia.divergentes),
      ultimos_movimentos: ultimosMovimentos
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// ---------------------------------------------------------------------------
// Movimentos (todas as carteiras) com filtros
// ?tipo=credito|debito &categoria= &metodo= &data_inicio=YYYY-MM-DD &data_fim= &q= &page= &limit=
// ---------------------------------------------------------------------------
router.get('/movimentos', async (req, res) => {
  try {
    const { tipo, categoria, metodo, data_inicio, data_fim, q } = req.query;
    const { limit, page, offset } = paginacao(req.query, 25);

    const where = [];
    const params = [];

    if (tipo === 'credito' || tipo === 'debito') {
      where.push('m.tipo = ?');
      params.push(tipo);
    }
    if (categoria) {
      where.push('m.categoria = ?');
      params.push(categoria);
    }
    if (metodo) {
      where.push('m.metodo = ?');
      params.push(metodo);
    }
    if (data_inicio && DATA_RE.test(data_inicio)) {
      where.push('m.criado_em >= ?');
      params.push(data_inicio);
    }
    if (data_fim && DATA_RE.test(data_fim)) {
      where.push('m.criado_em < DATE_ADD(?, INTERVAL 1 DAY)');
      params.push(data_fim);
    }
    if (q && q.trim()) {
      const termo = `%${q.trim()}%`;
      where.push('(u.nome LIKE ? OR a.numero_matricula LIKE ? OR m.referencia LIKE ? OR m.lote LIKE ?)');
      params.push(termo, termo, termo, termo);
    }

    const filtro = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const [[totais]] = await pool.query(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN m.tipo = 'credito' THEN m.valor END), 0) AS creditos,
              COALESCE(SUM(CASE WHEN m.tipo = 'debito' THEN m.valor END), 0) AS debitos
       ${JOIN_MOVIMENTOS} ${filtro}`,
      params
    );

    const [dados] = await pool.query(
      `SELECT ${COLUNAS_MOVIMENTO} ${JOIN_MOVIMENTOS} ${filtro}
       ORDER BY m.criado_em DESC, m.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({
      dados,
      total: Number(totais.total),
      page,
      limit,
      totais: { creditos: Number(totais.creditos), debitos: Number(totais.debitos) }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// ---------------------------------------------------------------------------
// Carteiras dos alunos (?q=nome ou matrícula &com_saldo=1 &page= &limit=)
// ---------------------------------------------------------------------------
router.get('/carteiras', async (req, res) => {
  try {
    const { q, com_saldo } = req.query;
    const { limit, page, offset } = paginacao(req.query, 25);

    const where = [];
    const params = [];
    if (q && q.trim()) {
      const termo = `%${q.trim()}%`;
      where.push('(u.nome LIKE ? OR a.numero_matricula LIKE ? OR u.email LIKE ?)');
      params.push(termo, termo, termo);
    }
    if (com_saldo === '1') where.push('c.saldo > 0');
    const filtro = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const base = `
      FROM alunos a
      JOIN usuarios u ON u.id = a.usuario_id
      LEFT JOIN cursos cu ON cu.id = a.curso_id
      LEFT JOIN carteiras c ON c.aluno_id = a.id`;

    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${base} ${filtro}`, params);

    const [dados] = await pool.query(
      `SELECT a.id AS aluno_id, a.numero_matricula, u.nome AS aluno_nome, u.email,
              cu.nome AS curso_nome, c.id AS carteira_id,
              COALESCE(c.saldo, 0) AS saldo,
              (SELECT COALESCE(SUM(valor), 0) FROM movimentos_carteira
                 WHERE carteira_id = c.id AND tipo = 'credito') AS total_creditos,
              (SELECT COALESCE(SUM(valor), 0) FROM movimentos_carteira
                 WHERE carteira_id = c.id AND tipo = 'debito') AS total_debitos,
              (SELECT MAX(criado_em) FROM movimentos_carteira
                 WHERE carteira_id = c.id) AS ultimo_movimento
       ${base} ${filtro}
       ORDER BY u.nome
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ dados, total: Number(total), page, limit });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// Detalhe da carteira de um aluno + extracto
router.get('/carteiras/:alunoId', async (req, res) => {
  try {
    const alunoId = parseInt(req.params.alunoId, 10);

    const [alunos] = await pool.query(
      `SELECT a.id AS aluno_id, a.numero_matricula, a.telefone, a.periodo, u.nome AS aluno_nome, u.email,
              cu.nome AS curso_nome, c.id AS carteira_id, COALESCE(c.saldo, 0) AS saldo,
              c.criado_em AS carteira_criada_em
       FROM alunos a
       JOIN usuarios u ON u.id = a.usuario_id
       LEFT JOIN cursos cu ON cu.id = a.curso_id
       LEFT JOIN carteiras c ON c.aluno_id = a.id
       WHERE a.id = ?`,
      [alunoId]
    );

    if (alunos.length === 0) {
      return res.status(404).json({ message: 'Aluno não encontrado' });
    }

    const aluno = alunos[0];

    const [[divida]] = await pool.query(
      `SELECT COUNT(*) AS quantidade, COALESCE(SUM(valor_total), 0) AS total
       FROM propinas WHERE aluno_id = ? AND status <> 'pago' AND ativo = 1`,
      [alunoId]
    );

    let movimentos = [];
    if (aluno.carteira_id) {
      [movimentos] = await pool.query(
        `SELECT id, tipo, categoria, valor, saldo_anterior, saldo_posterior, metodo,
                referencia, lote, descricao, propina_id, pagamento_id, criado_em
         FROM movimentos_carteira WHERE carteira_id = ?
         ORDER BY criado_em DESC, id DESC LIMIT 200`,
        [aluno.carteira_id]
      );
    }

    // Todos os pagamentos confirmados do aluno (inclui os anteriores à carteira digital)
    const [pagamentos] = await pool.query(
      `SELECT pg.id, pg.valor, pg.metodo_pagamento, pg.referencia, pg.data_pagamento,
              p.descricao, p.mes, p.ano_letivo, p.multa, m.lote
       FROM pagamentos pg
       JOIN propinas p ON p.id = pg.propina_id
       LEFT JOIN movimentos_carteira m ON m.pagamento_id = pg.id
       WHERE p.aluno_id = ? AND pg.status = 'confirmado'
       ORDER BY pg.data_pagamento DESC, pg.id DESC`,
      [alunoId]
    );

    res.json({
      ...aluno,
      saldo: Number(aluno.saldo),
      pagamentos,
      divida: { quantidade: Number(divida.quantidade), total: Number(divida.total) },
      movimentos
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// ---------------------------------------------------------------------------
// Recibos (2ª via) de qualquer aluno: um ou vários pagamentos num só PDF
//   GET /api/tesouraria/recibo?ids=12,13,14
// ---------------------------------------------------------------------------
router.get('/recibo', async (req, res) => {
  try {
    const [[emissor]] = await pool.query('SELECT nome FROM usuarios WHERE id = ?', [req.user.id]);
    await enviarRecibo(res, req.query.ids, { emitidoPor: emissor?.nome || req.user.email });
  } catch (error) {
    console.error(error);
    if (!res.headersSent) res.status(500).json({ message: 'Erro ao gerar o recibo' });
  }
});

// ---------------------------------------------------------------------------
// Relatório mensal de pagamentos, com filtro por curso
//   GET /api/tesouraria/relatorios/pagamentos?ano=2026&mes=12&curso_id=1&formato=json|xlsx|pdf
// ---------------------------------------------------------------------------
router.get('/relatorios/pagamentos', async (req, res) => {
  try {
    const formato = String(req.query.formato || 'json').toLowerCase();
    if (!['json', 'xlsx', 'pdf'].includes(formato)) {
      return res.status(400).json({ message: 'Formato inválido (json, xlsx ou pdf)' });
    }

    const dados = await relatorio.obterRelatorio(req.query);
    if (formato === 'json') return res.json(dados);

    const [[emissor]] = await pool.query('SELECT nome FROM usuarios WHERE id = ?', [req.user.id]);
    const opcoes = { emitidoPor: emissor?.nome || req.user.email };
    res.setHeader('Content-Disposition', `attachment; filename="${relatorio.nomeFicheiro(dados, formato)}"`);
    res.setHeader('Cache-Control', 'no-store');

    if (formato === 'xlsx') {
      const buffer = await relatorio.gerarExcel(dados, opcoes);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      return res.send(Buffer.from(buffer));
    }
    res.setHeader('Content-Type', 'application/pdf');
    relatorio.gerarPdf(dados, res, opcoes);
  } catch (error) {
    if (error instanceof relatorio.ErroRelatorio) return res.status(error.status).json({ message: error.message });
    console.error(error);
    if (!res.headersSent) res.status(500).json({ message: 'Erro ao gerar o relatório' });
  }
});

// ---------------------------------------------------------------------------
// Notificações (sino da tesouraria): pagamentos de propinas feitos pelos estudantes
// ---------------------------------------------------------------------------
router.get('/notificacoes/contagem', async (req, res) => {
  try {
    res.json(await notificacoes.contar(req.user.id));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// ?limite=10  ·  ?desde=<id> devolve só as mais recentes do que esse id
router.get('/notificacoes', async (req, res) => {
  try {
    const [dados, contagem] = await Promise.all([
      notificacoes.listar(req.user.id, { limite: req.query.limite, desde: req.query.desde }),
      notificacoes.contar(req.user.id)
    ]);
    res.json({ ...contagem, dados });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

router.post('/notificacoes/lidas', async (req, res) => {
  try {
    await notificacoes.marcarTodasLidas(req.user.id);
    res.json({ message: 'Todas as notificações marcadas como lidas', ...(await notificacoes.contar(req.user.id)) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

router.post('/notificacoes/:id/lida', async (req, res) => {
  try {
    await notificacoes.marcarLida(req.user.id, parseInt(req.params.id, 10));
    res.json(await notificacoes.contar(req.user.id));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

module.exports = router;
