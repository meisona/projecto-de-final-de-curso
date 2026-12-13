/**
 * Migração 005 — cursos repetidos
 *
 * Junta os cursos com o mesmo nome (sem diferença de maiúsculas, acentos ou espaços):
 *   1. mantém o curso original (o de menor id, dando preferência aos activos);
 *   2. passa os alunos dos cursos repetidos para o curso mantido;
 *   3. apaga os cursos repetidos;
 *   4. cria um índice ÚNICO no nome do curso, para não voltar a acontecer.
 *
 * Por segurança, sem "--aplicar" só MOSTRA o que vai fazer (não altera nada).
 *
 *   npm run migrate:cursos              → pré-visualizar
 *   npm run migrate:cursos:aplicar      → aplicar
 */
require('dotenv').config();
const pool = require('../config/database');

const APLICAR = process.argv.includes('--aplicar');
const NOME_INDICE = 'uq_cursos_nome';

const normalizar = (nome) =>
  String(nome || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const kz = (v) => `${Number(v).toLocaleString('pt-PT', { minimumFractionDigits: 2 })} Kz`;

async function temIndice() {
  const [rows] = await pool.query(
    `SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cursos' AND INDEX_NAME = ?`,
    [NOME_INDICE]
  );
  return rows.length > 0;
}

async function main() {
  const [cursos] = await pool.query(
    `SELECT c.id, c.nome, c.valor_propina, c.ativo, COUNT(a.id) AS alunos
       FROM cursos c LEFT JOIN alunos a ON a.curso_id = c.id
      GROUP BY c.id ORDER BY c.id`
  );

  // Agrupar por nome normalizado
  const grupos = new Map();
  for (const c of cursos) {
    const chave = normalizar(c.nome);
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(c);
  }
  const repetidos = [...grupos.values()]
    .filter((g) => g.length > 1)
    .map((g) => {
      const manter = [...g].sort((a, b) => (b.ativo - a.ativo) || (a.id - b.id))[0];
      return { manter, remover: g.filter((c) => c.id !== manter.id), ids: g.map((c) => c.id) };
    });

  console.log(`Cursos na base de dados: ${cursos.length}`);

  if (repetidos.length === 0) {
    console.log('✅ Não há cursos repetidos.');
  } else {
    console.log(`⚠️  ${repetidos.length} curso(s) repetido(s):\n`);
    for (const { manter, remover, ids } of repetidos) {
      console.log(`  • ${manter.nome}   (ids: ${ids.join(', ')})`);
      console.log(`      manter  id ${manter.id}  (${manter.alunos} aluno(s), propina ${kz(manter.valor_propina)})`);
      for (const r of remover) {
        const aviso = Number(r.valor_propina) !== Number(manter.valor_propina)
          ? `  ⚠️ propina diferente: ${kz(r.valor_propina)}`
          : '';
        console.log(`      apagar  id ${r.id}  (${r.alunos} aluno(s) passam para o id ${manter.id})${aviso}`);
      }
      if (remover.length === 0) {
        console.log('      ⚠️ não foi possível separar este grupo (ids iguais?) — fica como está');
      }
    }
    console.log('');
  }

  const indiceExiste = await temIndice();

  if (!APLICAR) {
    if (repetidos.length || !indiceExiste) {
      console.log('Nada foi alterado (pré-visualização).');
      console.log('Para aplicar:  npm run migrate:cursos:aplicar');
    }
    return;
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    let alunosMovidos = 0;
    for (const { manter, remover } of repetidos) {
      const ids = remover.map((r) => r.id);
      if (ids.length === 0) continue;
      const [upd] = await conn.query('UPDATE alunos SET curso_id = ? WHERE curso_id IN (?)', [manter.id, ids]);
      alunosMovidos += upd.affectedRows;
      // Se algum dos repetidos estava activo, o curso mantido fica activo
      if (remover.some((r) => r.ativo) && !manter.ativo) {
        await conn.query('UPDATE cursos SET ativo = 1 WHERE id = ?', [manter.id]);
      }
      await conn.query('DELETE FROM cursos WHERE id IN (?)', [ids]);
    }
    await conn.commit();
    if (repetidos.length) {
      const apagados = repetidos.reduce((s, g) => s + g.remover.length, 0);
      console.log(`✅ ${apagados} curso(s) repetido(s) apagado(s); ${alunosMovidos} aluno(s) passado(s) para o curso original.`);
    }
  } catch (erro) {
    await conn.rollback();
    throw erro;
  } finally {
    conn.release();
  }

  // Confirmar que não ficou nenhum repetido antes de criar o índice
  const [restantes] = await pool.query('SELECT nome FROM cursos');
  const vistos = new Set();
  const ainda = restantes.map((c) => normalizar(c.nome)).filter((n) => (vistos.has(n) ? true : (vistos.add(n), false)));
  if (ainda.length) {
    console.log(`⚠️  Ainda há nomes repetidos (${[...new Set(ainda)].join(', ')}). O índice único não foi criado.`);
    console.log('   Envie esta mensagem para análise.');
    process.exitCode = 1;
    return;
  }

  // Índice único: a partir de agora a base de dados recusa cursos com o mesmo nome
  if (!(await temIndice())) {
    await pool.query(`ALTER TABLE cursos ADD UNIQUE KEY ${NOME_INDICE} (nome)`);
    console.log('✅ Índice único criado: não é possível voltar a criar cursos com o mesmo nome.');
  } else {
    console.log('✓ O índice único já existe.');
  }
}

main()
  .catch((erro) => {
    console.error('❌ Erro na migração:', erro.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
