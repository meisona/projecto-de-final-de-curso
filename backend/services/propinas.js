/**
 * Geração das propinas dos estudantes.
 *
 * Ano lectivo do ISPEKA: de Outubro a Julho (10 meses). O ano lectivo "2026/2027"
 * vai de Outubro de 2026 a Julho de 2027. Agosto e Setembro são férias.
 *
 * Cada propina tem o valor da propina do curso e vence ao dia 10 do mês.
 * Nunca se criam propinas repetidas (o mesmo estudante, mês e ano).
 */
const pool = require('../config/database');

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];
const MES_INICIO = 10; // Outubro
const MES_FIM = 7; // Julho
const DIA_VENCIMENTO = 10;
const PRAZO_MINIMO_DIAS = 10; // prazo dado a quem é registado depois do dia de vencimento

class ErroPropinas extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const p2 = (n) => String(n).padStart(2, '0');
const dataISO = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;

/**
 * Ano lectivo em que uma data se encontra (o ano em que começa).
 * Out–Dez de 2026 e Jan–Jul de 2027 → 2026. Agosto e Setembro → o ano lectivo que vai começar.
 */
const anoLectivoDe = (data = new Date()) => {
  const mes = data.getMonth() + 1;
  return mes >= MES_INICIO || mes > MES_FIM ? data.getFullYear() : data.getFullYear() - 1;
};

const nomeAnoLectivo = (anoInicio) => `${anoInicio}/${anoInicio + 1}`;

/** Os 10 meses do ano lectivo, por ordem: [{ mes, ano }, …] (Out do 1.º ano … Jul do 2.º). */
const mesesDoAnoLectivo = (anoInicio) => {
  const meses = [];
  for (let i = 0; i < 10; i++) {
    const m = ((MES_INICIO - 1 + i) % 12) + 1;
    meses.push({ mes: m, ano: m >= MES_INICIO ? anoInicio : anoInicio + 1 });
  }
  return meses;
};

/** Posição (0–9) de um mês dentro do ano lectivo; -1 para Agosto e Setembro. */
const posicaoNoAnoLectivo = (mes) => mesesDoAnoLectivo(2000).findIndex((m) => m.mes === mes);

/**
 * Meses a criar e respectivos vencimentos.
 *  - desde / ate: mês (1–12) dentro do ano lectivo; por defeito todo o ano (Out → Jul)
 *  - hoje: se a propina do mês em curso já tiver passado do vencimento, dá-se um prazo
 *    de 10 dias a partir de hoje (para não nascer logo com multa)
 */
const planoDePropinas = ({ anoInicio, desde = MES_INICIO, ate = MES_FIM, dia = DIA_VENCIMENTO, hoje = new Date() }) => {
  const iDesde = posicaoNoAnoLectivo(Number(desde));
  const iAte = posicaoNoAnoLectivo(Number(ate));
  if (iDesde < 0 || iAte < 0) throw new ErroPropinas(400, 'Os meses têm de estar entre Outubro e Julho');
  if (iAte < iDesde) throw new ErroPropinas(400, 'O mês final tem de ser depois do mês inicial');

  const hojeSemHora = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  return mesesDoAnoLectivo(anoInicio)
    .slice(iDesde, iAte + 1)
    .map(({ mes, ano }) => {
      const ultimoDia = new Date(ano, mes, 0).getDate();
      let vencimento = new Date(ano, mes - 1, Math.min(dia, ultimoDia));
      const mesmoMes = ano === hoje.getFullYear() && mes === hoje.getMonth() + 1;
      if (mesmoMes && vencimento < hojeSemHora) {
        vencimento = new Date(hojeSemHora);
        vencimento.setDate(vencimento.getDate() + PRAZO_MINIMO_DIAS);
      }
      return { mes, ano, descricao: `Propina ${MESES[mes - 1]} ${ano}`, vencimento: dataISO(vencimento) };
    });
};

/**
 * Cria as propinas em falta de um estudante (dentro da ligação/transacção dada).
 * Devolve quantas foram criadas.
 */
const criarParaAluno = async (conn, { alunoId, valor, plano }) => {
  let criadas = 0;
  for (const p of plano) {
    const [r] = await conn.query(
      `INSERT INTO propinas (aluno_id, descricao, mes, ano_letivo, valor, multa, valor_total,
                             data_vencimento, status, tem_multa, ativo, criado_em)
       SELECT ?, ?, ?, ?, ?, 0, ?, ?, 'pendente', 0, 1, NOW()
         FROM DUAL
        WHERE NOT EXISTS (SELECT 1 FROM propinas WHERE aluno_id = ? AND mes = ? AND ano_letivo = ?)`,
      [alunoId, p.descricao, p.mes, p.ano, valor, valor, p.vencimento, alunoId, p.mes, p.ano]
    );
    criadas += r.affectedRows;
  }
  return criadas;
};

/**
 * Propinas de um estudante acabado de registar: do mês actual até Julho do ano lectivo
 * em curso (ou o ano lectivo inteiro, se for registado em Agosto/Setembro).
 */
const criarAoRegistar = async (conn, { alunoId, cursoId, hoje = new Date() }) => {
  const [[curso]] = await conn.query('SELECT valor_propina FROM cursos WHERE id = ?', [cursoId]);
  if (!curso) return 0;
  const anoInicio = anoLectivoDe(hoje);
  const mesActual = hoje.getMonth() + 1;
  const desde = posicaoNoAnoLectivo(mesActual) >= 0 ? mesActual : MES_INICIO;
  const plano = planoDePropinas({ anoInicio, desde, hoje });
  return criarParaAluno(conn, { alunoId, valor: curso.valor_propina, plano });
};

/**
 * Botão "Gerar propinas" do administrador: cria as propinas em falta de todos os
 * estudantes (ou de um curso) para os meses escolhidos de um ano lectivo.
 * Com simular = true só conta o que seria criado.
 */
const gerar = async ({ anoInicio, desde, ate, cursoId = null, simular = false, hoje = new Date() }) => {
  const ano = Number(anoInicio);
  if (!Number.isInteger(ano) || ano < 2000 || ano > 2100) throw new ErroPropinas(400, 'Ano lectivo inválido');
  const plano = planoDePropinas({ anoInicio: ano, desde: desde ?? MES_INICIO, ate: ate ?? MES_FIM, hoje });

  const params = [];
  let filtro = '';
  if (cursoId) {
    const [[curso]] = await pool.query('SELECT id FROM cursos WHERE id = ?', [cursoId]);
    if (!curso) throw new ErroPropinas(404, 'Curso não encontrado');
    filtro = 'WHERE a.curso_id = ?';
    params.push(Number(cursoId));
  }
  const [alunos] = await pool.query(
    `SELECT a.id, c.valor_propina FROM alunos a JOIN cursos c ON c.id = a.curso_id ${filtro}`,
    params
  );

  // Quantas já existem (para a pré-visualização e para o resumo)
  let existentes = 0;
  if (alunos.length) {
    const [[{ n }]] = await pool.query(
      `SELECT COUNT(*) AS n FROM propinas
        WHERE aluno_id IN (?) AND (${plano.map(() => '(mes = ? AND ano_letivo = ?)').join(' OR ')})`,
      [alunos.map((a) => a.id), ...plano.flatMap((p) => [p.mes, p.ano])]
    );
    existentes = n;
  }
  const possiveis = alunos.length * plano.length;
  const resumo = {
    ano_lectivo: nomeAnoLectivo(ano),
    meses: plano.map((p) => `${MESES[p.mes - 1]} ${p.ano}`),
    alunos: alunos.length,
    ja_existiam: existentes
  };
  if (simular) return { ...resumo, a_criar: possiveis - existentes };

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    let criadas = 0;
    for (const a of alunos) {
      criadas += await criarParaAluno(conn, { alunoId: a.id, valor: a.valor_propina, plano });
    }
    await conn.commit();
    return { ...resumo, criadas };
  } catch (erro) {
    await conn.rollback().catch(() => {});
    throw erro;
  } finally {
    conn.release();
  }
};

module.exports = {
  MESES,
  ErroPropinas,
  anoLectivoDe,
  nomeAnoLectivo,
  mesesDoAnoLectivo,
  planoDePropinas,
  criarAoRegistar,
  gerar
};
