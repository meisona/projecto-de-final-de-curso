/**
 * Serviço da Carteira Digital
 *
 * Toda a lógica de dinheiro fica aqui para que as rotas do aluno e da
 * tesouraria usem exactamente as mesmas regras.
 *
 * Regras importantes:
 *  - Os valores são calculados em cêntimos (inteiros) para evitar erros
 *    de arredondamento com números decimais em JavaScript.
 *  - Cada alteração de saldo acontece dentro de uma transacção, com a
 *    linha da carteira bloqueada (SELECT ... FOR UPDATE). Assim dois
 *    pedidos ao mesmo tempo não conseguem gastar o mesmo saldo duas vezes.
 *  - Todo o movimento fica registado em `movimentos_carteira` com o saldo
 *    antes e depois, o que permite à tesouraria reconstruir o extracto.
 */
const crypto = require('crypto');
const pool = require('../config/database');
const notificacoes = require('./notificacoes');

// ---------------------------------------------------------------------------
// Configuração
// ---------------------------------------------------------------------------
const CARREGAMENTO_MINIMO = Number(process.env.CARTEIRA_CARREGAMENTO_MIN) || 100;
const CARREGAMENTO_MAXIMO = Number(process.env.CARTEIRA_CARREGAMENTO_MAX) || 5000000;
const MAX_PROPINAS_POR_PAGAMENTO = 24;
const TAXA_MULTA = 0.15;

// A carteira só se carrega por Multicaixa Express, com o telemóvel associado à conta Express
const METODOS_CARREGAMENTO = {
  multicaixa: 'Multicaixa Express'
};

/**
 * Valida o telemóvel do Multicaixa Express (rede móvel angolana: 9 algarismos começados por 9).
 * Aceita espaços, hífenes e o indicativo +244 / 00244. Devolve "923456789" ou null.
 */
const normalizarTelemovel = (valor) => {
  let t = String(valor ?? '').replace(/[\s\-().]/g, '');
  t = t.replace(/^(\+|00)244/, '');
  return /^9\d{8}$/.test(t) ? t : null;
};

const CATEGORIAS = {
  carregamento: 'Carregamento',
  pagamento_propina: 'Pagamento de propina'
};

// ---------------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------------
class ErroCarteira extends Error {
  constructor(status, message, detalhes = {}) {
    super(message);
    this.status = status;
    this.detalhes = detalhes;
  }
}

const paraCentimos = (valor) => Math.round((parseFloat(valor) || 0) * 100);
const deCentimos = (centimos) => Number((centimos / 100).toFixed(2));

const gerarReferencia = (prefixo) => {
  const d = new Date();
  const data = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `${prefixo}-${data}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
};

/**
 * Calcula o valor actual de uma propina (com multa de 15% se já venceu).
 * Mesma regra que já existia em routes/pagamentos.js.
 */
const calcularValoresPropina = (propina, hoje = new Date()) => {
  const dia = new Date(hoje);
  dia.setHours(0, 0, 0, 0);
  const vencimento = new Date(propina.data_vencimento);
  vencimento.setHours(0, 0, 0, 0);

  const valorC = paraCentimos(propina.valor);
  let multaC = paraCentimos(propina.multa);
  let status = propina.status;
  let temMulta = propina.tem_multa ? 1 : 0;

  if (dia > vencimento && propina.status !== 'pago') {
    multaC = Math.round(valorC * TAXA_MULTA);
    status = 'atrasado';
    temMulta = 1;
  } else if (!(temMulta && multaC > 0)) {
    multaC = 0;
  }

  return {
    valorC,
    multaC,
    totalC: valorC + multaC,
    status,
    tem_multa: temMulta
  };
};

const obterAlunoId = async (conn, usuarioId) => {
  const [rows] = await conn.query('SELECT id FROM alunos WHERE usuario_id = ?', [usuarioId]);
  if (rows.length === 0) throw new ErroCarteira(404, 'Aluno não encontrado');
  return rows[0].id;
};

/**
 * Devolve a carteira do aluno, criando-a com saldo 0 se ainda não existir.
 * Com `bloquear = true` a linha fica bloqueada até ao fim da transacção.
 */
const obterCarteira = async (conn, alunoId, bloquear = false) => {
  const sql = `SELECT * FROM carteiras WHERE aluno_id = ?${bloquear ? ' FOR UPDATE' : ''}`;
  let [rows] = await conn.query(sql, [alunoId]);
  if (rows.length === 0) {
    // Só cria quando falta: fazer sempre o INSERT antes do FOR UPDATE causa deadlocks
    await conn.query('INSERT IGNORE INTO carteiras (aluno_id, saldo) VALUES (?, 0)', [alunoId]);
    [rows] = await conn.query(sql, [alunoId]);
  }
  return rows[0];
};

// Erros de concorrência do MySQL que se resolvem repetindo a transacção
const ERROS_REPETIVEIS = new Set([1213 /* deadlock */, 1205 /* lock wait timeout */]);

const emTransacao = async (fn, tentativas = 3) => {
  for (let tentativa = 1; ; tentativa++) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const resultado = await fn(conn);
      await conn.commit();
      return resultado;
    } catch (error) {
      await conn.rollback();
      if (ERROS_REPETIVEIS.has(error.errno) && tentativa < tentativas) {
        await new Promise((r) => setTimeout(r, 20 * tentativa + Math.random() * 30));
        continue;
      }
      throw error;
    } finally {
      conn.release();
    }
  }
};

const registarMovimento = (conn, dados) =>
  conn.query(
    `INSERT INTO movimentos_carteira
      (carteira_id, tipo, categoria, valor, saldo_anterior, saldo_posterior,
       metodo, telefone, referencia, lote, descricao, propina_id, pagamento_id, usuario_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      dados.carteira_id,
      dados.tipo,
      dados.categoria,
      deCentimos(dados.valorC),
      deCentimos(dados.saldoAnteriorC),
      deCentimos(dados.saldoPosteriorC),
      dados.metodo || null,
      dados.telefone || null,
      dados.referencia,
      dados.lote || null,
      dados.descricao || null,
      dados.propina_id || null,
      dados.pagamento_id || null,
      dados.usuario_id || null
    ]
  );

// ---------------------------------------------------------------------------
// Operações do aluno
// ---------------------------------------------------------------------------

/** Saldo e dados básicos da carteira do aluno autenticado. */
const consultarCarteira = async (usuarioId) => {
  const alunoId = await obterAlunoId(pool, usuarioId);
  const carteira = await obterCarteira(pool, alunoId);
  return {
    id: carteira.id,
    saldo: Number(carteira.saldo),
    atualizado_em: carteira.atualizado_em,
    limites: { carregamento_minimo: CARREGAMENTO_MINIMO, carregamento_maximo: CARREGAMENTO_MAXIMO },
    metodos_carregamento: Object.entries(METODOS_CARREGAMENTO).map(([id, nome]) => ({ id, nome }))
  };
};

/** Extracto de movimentos da carteira do aluno (paginado). */
const listarMovimentosAluno = async (usuarioId, { page = 1, limit = 20 } = {}) => {
  const alunoId = await obterAlunoId(pool, usuarioId);
  const carteira = await obterCarteira(pool, alunoId);
  const lim = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
  const pag = Math.max(parseInt(page, 10) || 1, 1);

  const [[{ total }]] = await pool.query(
    'SELECT COUNT(*) AS total FROM movimentos_carteira WHERE carteira_id = ?',
    [carteira.id]
  );
  const [dados] = await pool.query(
    `SELECT m.id, m.tipo, m.categoria, m.valor, m.saldo_anterior, m.saldo_posterior,
            m.metodo, m.referencia, m.lote, m.descricao, m.propina_id, m.criado_em
     FROM movimentos_carteira m
     WHERE m.carteira_id = ?
     ORDER BY m.criado_em DESC, m.id DESC
     LIMIT ? OFFSET ?`,
    [carteira.id, lim, (pag - 1) * lim]
  );

  return { dados, total, page: pag, limit: lim };
};

/**
 * Carregamento instantâneo (simulado) da carteira.
 * Num ambiente real este passo seria confirmado pelo gateway de pagamento.
 */
const carregarCarteira = async (usuarioId, { valor, metodo = 'multicaixa', telefone }) => {
  if (!METODOS_CARREGAMENTO[metodo]) {
    throw new ErroCarteira(400, 'A carteira só pode ser carregada por Multicaixa Express');
  }
  const telemovel = normalizarTelemovel(telefone);
  if (!telemovel) {
    throw new ErroCarteira(
      400,
      'Indique o número de telemóvel associado ao Multicaixa Express (9 algarismos, ex.: 923 456 789)'
    );
  }
  const numero = Number(valor);
  if (!Number.isFinite(numero) || numero <= 0) {
    throw new ErroCarteira(400, 'Indique um valor válido');
  }
  if (Math.abs(numero * 100 - Math.round(numero * 100)) > 1e-6) {
    throw new ErroCarteira(400, 'O valor só pode ter até 2 casas decimais');
  }
  if (numero < CARREGAMENTO_MINIMO || numero > CARREGAMENTO_MAXIMO) {
    throw new ErroCarteira(
      400,
      `O carregamento deve estar entre ${CARREGAMENTO_MINIMO} Kz e ${CARREGAMENTO_MAXIMO} Kz`
    );
  }

  const valorC = paraCentimos(numero);

  return emTransacao(async (conn) => {
    const alunoId = await obterAlunoId(conn, usuarioId);
    const carteira = await obterCarteira(conn, alunoId, true);
    const saldoAnteriorC = paraCentimos(carteira.saldo);
    const saldoPosteriorC = saldoAnteriorC + valorC;
    const referencia = gerarReferencia('CAR');

    await registarMovimento(conn, {
      carteira_id: carteira.id,
      tipo: 'credito',
      categoria: 'carregamento',
      valorC,
      saldoAnteriorC,
      saldoPosteriorC,
      metodo,
      telefone: telemovel,
      referencia,
      // O telemóvel fica guardado só para auditoria: não aparece na descrição nem nos ecrãs
      descricao: `Carregamento via ${METODOS_CARREGAMENTO[metodo]}`,
      usuario_id: usuarioId
    });

    await conn.query('UPDATE carteiras SET saldo = ? WHERE id = ?', [
      deCentimos(saldoPosteriorC),
      carteira.id
    ]);

    return {
      referencia,
      valor: deCentimos(valorC),
      metodo,
      saldo_anterior: deCentimos(saldoAnteriorC),
      saldo_atual: deCentimos(saldoPosteriorC)
    };
  });
};

/**
 * Paga uma ou várias propinas de uma só vez, debitando o total da carteira.
 * Ou paga todas, ou não paga nenhuma (transacção única).
 */
const pagarPropinas = async (usuarioId, propinaIds) => {
  const ids = [...new Set((Array.isArray(propinaIds) ? propinaIds : [propinaIds])
    .map((id) => parseInt(id, 10))
    .filter((id) => Number.isInteger(id) && id > 0))];

  if (ids.length === 0) {
    throw new ErroCarteira(400, 'Seleccione pelo menos uma propina');
  }
  if (ids.length > MAX_PROPINAS_POR_PAGAMENTO) {
    throw new ErroCarteira(400, `Pode pagar no máximo ${MAX_PROPINAS_POR_PAGAMENTO} propinas de uma vez`);
  }

  const resultado = await emTransacao(async (conn) => {
    const alunoId = await obterAlunoId(conn, usuarioId);
    // Bloquear primeiro a carteira e depois as propinas (ordem fixa evita deadlocks)
    const carteira = await obterCarteira(conn, alunoId, true);

    const [propinas] = await conn.query(
      `SELECT * FROM propinas
       WHERE id IN (?) AND aluno_id = ?
       ORDER BY ano_letivo, mes, id
       FOR UPDATE`,
      [ids, alunoId]
    );

    if (propinas.length !== ids.length) {
      throw new ErroCarteira(404, 'Uma ou mais propinas não foram encontradas');
    }

    const jaPagas = propinas.filter((p) => p.status === 'pago');
    if (jaPagas.length > 0) {
      throw new ErroCarteira(400, `Já paga: ${jaPagas.map((p) => p.descricao).join(', ')}`);
    }

    const inactivas = propinas.filter((p) => Number(p.ativo) === 0);
    if (inactivas.length > 0) {
      throw new ErroCarteira(
        400,
        `Ainda não disponível para pagamento: ${inactivas.map((p) => p.descricao).join(', ')}`
      );
    }

    const hoje = new Date();
    const itens = propinas.map((p) => ({ propina: p, calc: calcularValoresPropina(p, hoje) }));
    const totalC = itens.reduce((soma, i) => soma + i.calc.totalC, 0);
    const saldoInicialC = paraCentimos(carteira.saldo);

    if (saldoInicialC < totalC) {
      throw new ErroCarteira(400, 'Saldo insuficiente na carteira', {
        codigo: 'SALDO_INSUFICIENTE',
        saldo: deCentimos(saldoInicialC),
        total: deCentimos(totalC),
        em_falta: deCentimos(totalC - saldoInicialC)
      });
    }

    const lote = gerarReferencia('LOT');
    let saldoC = saldoInicialC;
    const pagamentos = [];

    for (const { propina, calc } of itens) {
      const referencia = gerarReferencia('PAG');

      const [pagamento] = await conn.query(
        `INSERT INTO pagamentos
          (propina_id, valor, metodo_pagamento, referencia, data_pagamento, status, observacoes)
         VALUES (?, ?, 'carteira', ?, NOW(), 'confirmado', ?)`,
        [propina.id, deCentimos(calc.totalC), referencia, `Pago pela carteira digital (lote ${lote})`]
      );

      await conn.query(
        `UPDATE propinas
         SET status = 'pago', data_pagamento = NOW(), multa = ?, valor_total = ?, tem_multa = ?
         WHERE id = ?`,
        [deCentimos(calc.multaC), deCentimos(calc.totalC), calc.tem_multa, propina.id]
      );

      await registarMovimento(conn, {
        carteira_id: carteira.id,
        tipo: 'debito',
        categoria: 'pagamento_propina',
        valorC: calc.totalC,
        saldoAnteriorC: saldoC,
        saldoPosteriorC: saldoC - calc.totalC,
        metodo: 'carteira',
        referencia,
        lote,
        descricao: propina.descricao + (calc.multaC > 0 ? ' (inclui multa de 15%)' : ''),
        propina_id: propina.id,
        pagamento_id: pagamento.insertId,
        usuario_id: usuarioId
      });

      saldoC -= calc.totalC;
      pagamentos.push({
        pagamento_id: pagamento.insertId,
        propina_id: propina.id,
        descricao: propina.descricao,
        mes: propina.mes,
        ano_letivo: propina.ano_letivo,
        valor: deCentimos(calc.valorC),
        multa: deCentimos(calc.multaC),
        total: deCentimos(calc.totalC),
        referencia
      });
    }

    await conn.query('UPDATE carteiras SET saldo = ? WHERE id = ?', [deCentimos(saldoC), carteira.id]);

    return {
      lote,
      quantidade: pagamentos.length,
      total_debitado: deCentimos(totalC),
      saldo_anterior: deCentimos(saldoInicialC),
      saldo_atual: deCentimos(saldoC),
      pagamentos
    };
  });

  // Avisar a tesouraria. Fora da transacção e sem afectar o pagamento:
  // se a notificação falhar, o pagamento do estudante continua gravado.
  try {
    await notificacoes.notificarPagamento(usuarioId, resultado);
  } catch (error) {
    console.error('Não foi possível criar a notificação do pagamento:', error.message);
  }

  return resultado;
};

/** Converte um erro em resposta HTTP. */
const responderErro = (res, error) => {
  if (error instanceof ErroCarteira) {
    return res.status(error.status).json({ message: error.message, ...error.detalhes });
  }
  console.error(error);
  return res.status(500).json({ message: 'Erro no servidor' });
};

module.exports = {
  METODOS_CARREGAMENTO,
  normalizarTelemovel,
  CATEGORIAS,
  ErroCarteira,
  calcularValoresPropina,
  deCentimos,
  consultarCarteira,
  listarMovimentosAluno,
  carregarCarteira,
  pagarPropinas,
  responderErro
};
