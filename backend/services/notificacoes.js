/**
 * Notificações da tesouraria.
 *
 * Cada pagamento de propinas (um lote) gera uma notificação, comum a toda a tesouraria.
 * O estado "lida" é guardado por utilizador em notificacoes_lidas.
 */
const pool = require('../config/database');

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const DIAS_VISIVEIS = 30; // só contam/aparecem as notificações dos últimos 30 dias

const kz = (v) => `${Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ').replace(/,00$/, '')} Kz`;

/**
 * Cria a notificação de um pagamento já gravado.
 * `resultado` é o que pagarPropinas devolve (lote, quantidade, total, pagamentos).
 */
const notificarPagamento = async (usuarioId, resultado) => {
  const [[aluno]] = await pool.query(
    `SELECT a.id, a.numero_matricula, u.nome
     FROM alunos a JOIN usuarios u ON u.id = a.usuario_id
     WHERE a.usuario_id = ?`,
    [usuarioId]
  );
  if (!aluno) return null;

  const meses = resultado.pagamentos.map((p) => `${MESES[p.mes - 1]}/${p.ano_letivo}`);
  const lista = meses.length > 4 ? `${meses.slice(0, 4).join(', ')} e mais ${meses.length - 4}` : meses.join(', ');
  const titulo =
    resultado.quantidade === 1
      ? `${aluno.nome} pagou 1 propina`
      : `${aluno.nome} pagou ${resultado.quantidade} propinas`;
  const mensagem = `${aluno.numero_matricula} · ${lista} · ${kz(resultado.total_debitado)}`;

  const [r] = await pool.query(
    `INSERT INTO notificacoes (tipo, titulo, mensagem, valor, lote, aluno_id)
     VALUES ('pagamento_propina', ?, ?, ?, ?, ?)`,
    [titulo.slice(0, 120), mensagem.slice(0, 255), resultado.total_debitado, resultado.lote, aluno.id]
  );
  return r.insertId;
};

/** Número de não lidas e id da mais recente (para o sino detectar novidades). */
const contar = async (usuarioId) => {
  const [[r]] = await pool.query(
    `SELECT COUNT(l.notificacao_id IS NULL OR NULL) AS nao_lidas, COALESCE(MAX(n.id), 0) AS ultima_id
     FROM notificacoes n
     LEFT JOIN notificacoes_lidas l ON l.notificacao_id = n.id AND l.usuario_id = ?
     WHERE n.criado_em >= NOW() - INTERVAL ${DIAS_VISIVEIS} DAY`,
    [usuarioId]
  );
  return { nao_lidas: Number(r.nao_lidas), ultima_id: Number(r.ultima_id) };
};

/** Lista as notificações mais recentes, com o estado "lida" deste utilizador. */
const listar = async (usuarioId, { limite = 10, desde = 0 } = {}) => {
  const lim = Math.min(Math.max(parseInt(limite, 10) || 10, 1), 50);
  const [dados] = await pool.query(
    `SELECT n.id, n.tipo, n.titulo, n.mensagem, n.valor, n.lote, n.aluno_id, n.criado_em,
            (l.notificacao_id IS NOT NULL) AS lida
     FROM notificacoes n
     LEFT JOIN notificacoes_lidas l ON l.notificacao_id = n.id AND l.usuario_id = ?
     WHERE n.criado_em >= NOW() - INTERVAL ${DIAS_VISIVEIS} DAY AND n.id > ?
     ORDER BY n.id DESC
     LIMIT ?`,
    [usuarioId, parseInt(desde, 10) || 0, lim]
  );
  return dados.map((n) => ({ ...n, lida: Boolean(n.lida), valor: n.valor === null ? null : Number(n.valor) }));
};

const marcarLida = async (usuarioId, notificacaoId) => {
  const [r] = await pool.query(
    'INSERT IGNORE INTO notificacoes_lidas (notificacao_id, usuario_id) SELECT id, ? FROM notificacoes WHERE id = ?',
    [usuarioId, notificacaoId]
  );
  return r.affectedRows;
};

const marcarTodasLidas = async (usuarioId) => {
  const [r] = await pool.query(
    `INSERT IGNORE INTO notificacoes_lidas (notificacao_id, usuario_id)
     SELECT n.id, ? FROM notificacoes n WHERE n.criado_em >= NOW() - INTERVAL ${DIAS_VISIVEIS} DAY`,
    [usuarioId]
  );
  return r.affectedRows;
};

module.exports = { notificarPagamento, contar, listar, marcarLida, marcarTodasLidas };
