/**
 * Registo de estudantes pelo administrador.
 *
 * Só a instituição cria contas de estudante. A conta fica "por activar" até o estudante
 * abrir o link enviado por e-mail e escolher a própria senha: o administrador nunca
 * conhece nem entrega senhas.
 */
const crypto = require('crypto');
const pool = require('../config/database');
const { validarDadosPessoais, PERIODOS } = require('./validacao');
const { enviarEmailActivacao, emailConfigurado } = require('./email');
const links = require('./links');
const propinas = require('./propinas');

// Números de estudante: 6 algarismos, atribuídos pelo sistema em sequência (o maior + 1)
const NUMERO_INICIAL = Number(process.env.NUMERO_ESTUDANTE_INICIAL) || 245480;
const NUMERO_MAXIMO = 999999;
const TENTATIVAS_NUMERO = 5;
const BI_RE = /^[0-9A-Z]{6,20}$/;
const MAX_IMPORTACAO = 500;

class ErroEstudante extends Error {
  constructor(status, message, erros = undefined) {
    super(message);
    this.status = status;
    this.erros = erros;
  }
}

const semAcentos = (t) =>
  String(t ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/** Valida e normaliza os dados de um estudante. Devolve { erros, dados }. */
const validar = (entrada) => {
  const { erros, dados } = validarDadosPessoais(entrada);
  const bi = String(entrada.bi ?? '').replace(/\s+/g, '').toUpperCase();
  const cursoId = Number(entrada.curso_id);

  if (!BI_RE.test(bi)) erros.bi = 'Bilhete de identidade inválido (ex.: 001234567LA045)';
  if (!Number.isInteger(cursoId) || cursoId < 1) erros.curso_id = 'Escolha o curso';

  return { erros, dados: { ...dados, bi, curso_id: cursoId } };
};

/** Confirma, dentro da transacção, que número, e-mail e BI ainda não estão usados. */
const verificarDuplicados = async (conn, { email, bi, curso_id: cursoId }) => {
  const erros = {};
  const [[curso]] = await conn.query('SELECT id FROM cursos WHERE id = ?', [cursoId]);
  if (!curso) erros.curso_id = 'Curso inválido';

  const [[porEmail]] = await conn.query('SELECT id FROM usuarios WHERE email = ?', [email]);
  if (porEmail) erros.email = 'Já existe uma conta com este e-mail';
  const [[porBi]] = await conn.query("SELECT id FROM alunos WHERE UPPER(REPLACE(bi, ' ', '')) = ?", [bi]);
  if (porBi) erros.bi = 'Já existe um estudante com este bilhete de identidade';

  if (Object.keys(erros).length) {
    throw new ErroEstudante(erros.curso_id && Object.keys(erros).length === 1 ? 400 : 409, Object.values(erros)[0], erros);
  }
};

/**
 * Próximo número de estudante: o maior número de 6 algarismos já atribuído + 1
 * (os números antigos, como ISPEKA20240001, não entram na sequência).
 */
const proximoNumero = async (conn = pool) => {
  const [[{ maior }]] = await conn.query(
    "SELECT MAX(CAST(numero_matricula AS UNSIGNED)) AS maior FROM alunos WHERE numero_matricula REGEXP '^[0-9]{6}$'"
  );
  const proximo = Math.max(Number(maior || 0) + 1, NUMERO_INICIAL);
  if (proximo > NUMERO_MAXIMO) throw new ErroEstudante(409, 'Esgotaram-se os números de estudante de 6 algarismos');
  return String(proximo);
};

const numeroRepetido = (erro) => erro.code === 'ER_DUP_ENTRY' && /numero_matricula/.test(erro.sqlMessage || erro.message || '');

/** Envia o e-mail de activação. Uma falha no envio não desfaz o registo (pode reenviar-se). */
const enviarActivacao = async ({ email, nome, numero, link, minutos }) => {
  try {
    const envio = await enviarEmailActivacao({ para: email, nome, numero, link, horas: minutos / 60 });
    return { email_enviado: Boolean(envio?.enviado) };
  } catch (erro) {
    console.error('Falha ao enviar o e-mail de activação:', erro.message);
    return {
      email_enviado: false,
      erro_email: `O estudante foi registado, mas o e-mail não foi enviado: ${erro.message} Depois de corrigir, use "Reenviar activação".`
    };
  }
};

/**
 * Cria um estudante: utilizador (sem senha utilizável) + aluno + link de activação.
 * Devolve { aluno, email_enviado, link_activacao? }.
 * O link só é devolvido quando não há servidor de e-mail configurado (modo de
 * desenvolvimento / demonstração), para o administrador o poder entregar.
 */
const criar = async (entrada, { ip = null } = {}) => {
  const { erros, dados } = validar(entrada);
  if (Object.keys(erros).length) throw new ErroEstudante(400, Object.values(erros)[0], erros);

  let criado;
  // Se outro registo, ao mesmo tempo, ficar com o mesmo número, tenta-se o seguinte
  for (let tentativa = 1; !criado; tentativa++) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await verificarDuplicados(conn, dados);
      const numero = await proximoNumero(conn);

      // Senha impossível de usar até a conta ser activada (não é um hash bcrypt válido)
      const senhaBloqueada = `!por-activar:${crypto.randomBytes(16).toString('hex')}`;
      const [u] = await conn.query(
        `INSERT INTO usuarios (nome, email, senha, tipo, ativada_em, criado_em)
         VALUES (?, ?, ?, 'aluno', NULL, NOW())`,
        [dados.nome, dados.email, senhaBloqueada]
      );
      const [a] = await conn.query(
        `INSERT INTO alunos (usuario_id, numero_matricula, bi, telefone, curso_id, periodo, ano_ingresso)
         VALUES (?, ?, ?, ?, ?, ?, YEAR(NOW()))`,
        [u.insertId, numero, dados.bi, dados.telefone, dados.curso_id, dados.periodo]
      );
      // Propinas do ano lectivo em curso, do mês actual até Julho
      const propinasCriadas = await propinas.criarAoRegistar(conn, { alunoId: a.insertId, cursoId: dados.curso_id });
      const { link, minutos } = await links.criarLink(conn, { usuarioId: u.insertId, tipo: 'activacao', ip });
      await conn.commit();
      criado = { alunoId: a.insertId, usuarioId: u.insertId, numero, link, minutos, propinasCriadas };
    } catch (erro) {
      await conn.rollback().catch(() => {});
      if (numeroRepetido(erro) && tentativa < TENTATIVAS_NUMERO) continue;
      if (erro.code === 'ER_DUP_ENTRY') {
        throw new ErroEstudante(409, 'Já existe um estudante com estes dados (e-mail ou bilhete de identidade)');
      }
      throw erro;
    } finally {
      conn.release();
    }
  }

  const envio = await enviarActivacao({
    email: dados.email,
    nome: dados.nome,
    numero: criado.numero,
    link: criado.link,
    minutos: criado.minutos
  });
  return {
    aluno: { id: criado.alunoId, numero: criado.numero, nome: dados.nome, email: dados.email },
    propinas_criadas: criado.propinasCriadas,
    ...envio,
    ...(emailConfigurado() ? {} : { link_activacao: criado.link })
  };
};

/** Gera um link novo (invalida o anterior) e reenvia o e-mail. Só para contas por activar. */
const reenviarActivacao = async (alunoId, { ip = null } = {}) => {
  const [[aluno]] = await pool.query(
    `SELECT a.id, a.numero_matricula, u.id AS usuario_id, u.nome, u.email, u.ativada_em
       FROM alunos a JOIN usuarios u ON u.id = a.usuario_id WHERE a.id = ?`,
    [alunoId]
  );
  if (!aluno) throw new ErroEstudante(404, 'Estudante não encontrado');
  if (aluno.ativada_em) throw new ErroEstudante(409, 'Esta conta já está activada');

  const { link, minutos } = await links.criarLink(pool, { usuarioId: aluno.usuario_id, tipo: 'activacao', ip });
  const envio = await enviarActivacao({ email: aluno.email, nome: aluno.nome, numero: aluno.numero_matricula, link, minutos });
  return { ...envio, ...(emailConfigurado() ? {} : { link_activacao: link }) };
};

/** Lista paginada com pesquisa e filtros (curso, estado da conta). */
const listar = async ({ q = '', curso_id: cursoId = '', estado = '', page = 1, limit = 20 } = {}) => {
  const lim = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 200);
  const pag = Math.max(parseInt(page, 10) || 1, 1);

  const onde = [];
  const params = [];
  if (estado === 'activa') onde.push('u.ativada_em IS NOT NULL AND u.bloqueado_em IS NULL');
  if (estado === 'por_activar') onde.push('u.ativada_em IS NULL');
  if (estado === 'bloqueada') onde.push('u.bloqueado_em IS NOT NULL');
  if (cursoId) {
    onde.push('a.curso_id = ?');
    params.push(Number(cursoId));
  }
  const termo = String(q).trim();
  if (termo) {
    onde.push('(a.numero_matricula LIKE ? OR u.nome LIKE ? OR u.email LIKE ? OR a.bi LIKE ?)');
    params.push(`${termo}%`, `%${termo}%`, `%${termo}%`, `${termo}%`);
  }
  const where = onde.length ? `WHERE ${onde.join(' AND ')}` : '';
  const base = `FROM alunos a JOIN usuarios u ON u.id = a.usuario_id LEFT JOIN cursos c ON c.id = a.curso_id`;

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${base} ${where}`, params);
  const [dados] = await pool.query(
    `SELECT a.id, a.numero_matricula, a.bi, a.telefone, a.periodo, a.curso_id, c.nome AS curso_nome,
            u.nome, u.email, u.ativada_em, u.bloqueado_em, u.criado_em,
            (SELECT MAX(r.expira_em) FROM redefinicoes_senha r
              WHERE r.usuario_id = u.id AND r.tipo = 'activacao' AND r.usado_em IS NULL) AS activacao_expira_em
       ${base} ${where}
      ORDER BY u.criado_em IS NULL, u.criado_em DESC, a.id DESC
      LIMIT ? OFFSET ?`,
    [...params, lim, (pag - 1) * lim]
  );
  const [[resumo]] = await pool.query(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(u.ativada_em IS NOT NULL), 0) AS activas,
            COALESCE(SUM(u.ativada_em IS NULL), 0) AS por_activar
       FROM alunos a JOIN usuarios u ON u.id = a.usuario_id`
  );

  return {
    dados: dados.map((d) => ({
      ...d,
      estado: !d.ativada_em ? 'por_activar' : d.bloqueado_em ? 'bloqueada' : 'activa'
    })),
    total,
    page: pag,
    limit: lim,
    resumo: { total: resumo.total, activas: Number(resumo.activas), por_activar: Number(resumo.por_activar) }
  };
};

// ---------------------------------------------------------------------------
// Importação de uma lista (CSV / Excel copiado): uma linha por estudante
//   nome;email;bi;telefone;curso;periodo
// O número de estudante é atribuído pelo sistema. Se a lista ainda tiver uma coluna
// de número no início (formato antigo), essa coluna é ignorada.
// ---------------------------------------------------------------------------
const COLUNAS = ['nome', 'email', 'bi', 'telefone', 'curso', 'periodo'];
const PERIODO_POR_NOME = Object.fromEntries(
  Object.entries(PERIODOS).flatMap(([id, nome]) => [[id, id], [semAcentos(nome), id]])
);

const separarLinha = (linha) => {
  const sep = linha.includes('\t') ? '\t' : linha.includes(';') ? ';' : ',';
  return linha.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, '$1').trim());
};

/**
 * Importa vários estudantes. Cada linha é criada na sua própria transacção:
 * as linhas válidas ficam registadas e as inválidas voltam com o motivo.
 */
const importar = async (texto, { ip = null } = {}) => {
  const linhas = String(texto || '')
    .split(/\r?\n/)
    .map((l, i) => ({ n: i + 1, l: l.trim() }))
    .filter(({ l }) => l);

  // Ignorar a linha de cabeçalho, se existir
  if (linhas.length && /n[uú]mero|nome|e-?mail/i.test(linhas[0].l) && !/@\S+\.\S/.test(linhas[0].l)) linhas.shift();

  if (linhas.length === 0) throw new ErroEstudante(400, 'A lista está vazia');
  if (linhas.length > MAX_IMPORTACAO) throw new ErroEstudante(400, `No máximo ${MAX_IMPORTACAO} estudantes de cada vez`);

  const [cursos] = await pool.query('SELECT id, nome FROM cursos');
  const cursoPorNome = new Map(cursos.map((c) => [semAcentos(c.nome), c.id]));

  const criados = [];
  const erros = [];
  const linksActivacao = [];
  for (const { n, l } of linhas) {
    let colunas = separarLinha(l);
    if (colunas.length > COLUNAS.length && /^\d{6}$/.test(colunas[0])) colunas = colunas.slice(1); // número antigo: ignorado
    const valores = Object.fromEntries(colunas.map((v, i) => [COLUNAS[i], v]));
    const cursoTexto = valores.curso || '';
    const cursoId = /^\d+$/.test(cursoTexto) ? Number(cursoTexto) : cursoPorNome.get(semAcentos(cursoTexto));
    const periodo = PERIODO_POR_NOME[semAcentos(valores.periodo)] || valores.periodo;

    try {
      if (!cursoId) throw new ErroEstudante(400, `Curso desconhecido: "${cursoTexto || '(vazio)'}"`);
      const r = await criar({ ...valores, curso_id: cursoId, periodo }, { ip });
      criados.push({ linha: n, numero: r.aluno.numero, nome: r.aluno.nome, email_enviado: r.email_enviado });
      if (r.link_activacao) linksActivacao.push({ numero: r.aluno.numero, nome: r.aluno.nome, link: r.link_activacao });
    } catch (erro) {
      if (!(erro instanceof ErroEstudante)) throw erro;
      erros.push({ linha: n, nome: valores.nome || '', mensagem: erro.message });
    }
  }

  return { criados, erros, ...(emailConfigurado() ? {} : { links_activacao: linksActivacao }) };
};

module.exports = { ErroEstudante, validar, criar, reenviarActivacao, listar, importar, proximoNumero, MAX_IMPORTACAO };
