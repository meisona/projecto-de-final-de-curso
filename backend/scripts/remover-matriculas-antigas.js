/**
 * Elimina os estudantes com número de matrícula antigo (ex.: ISPEKA20240001).
 * Os números de estudante actuais têm 6 algarismos (ex.: 245480) e não são tocados.
 *
 * Apaga TUDO o que pertence a esses estudantes: conta, propinas, pagamentos, carteira,
 * movimentos e notificações. Não se pode desfazer — por isso, sem "aplicar", só MOSTRA
 * o que vai apagar.
 *
 * Uso (a partir da pasta backend):
 *   npm run remover-matriculas-antigas            → pré-visualizar
 *   npm run remover-matriculas-antigas:aplicar    → apagar
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const pool = require('../config/database');

const APLICAR = process.argv.includes('--aplicar');
const kz = (v) => `${Number(v || 0).toLocaleString('pt-PT', { minimumFractionDigits: 2 })} Kz`;

const apagarAluno = async (conn, aluno) => {
  const [carteiras] = await conn.query('SELECT id FROM carteiras WHERE aluno_id = ?', [aluno.id]);
  const carteiraIds = carteiras.map((c) => c.id);
  const [propinas] = await conn.query('SELECT id FROM propinas WHERE aluno_id = ?', [aluno.id]);
  const propinaIds = propinas.map((p) => p.id);

  // Ordem: primeiro o que aponta para os outros registos
  if (carteiraIds.length) await conn.query('DELETE FROM movimentos_carteira WHERE carteira_id IN (?)', [carteiraIds]);
  if (propinaIds.length) {
    await conn.query('DELETE FROM movimentos_carteira WHERE propina_id IN (?)', [propinaIds]);
    await conn.query(
      'DELETE FROM movimentos_carteira WHERE pagamento_id IN (SELECT id FROM pagamentos WHERE propina_id IN (?))',
      [propinaIds]
    );
    await conn.query('DELETE FROM pagamentos WHERE propina_id IN (?)', [propinaIds]);
  }
  await conn.query('DELETE FROM notificacoes WHERE aluno_id = ?', [aluno.id]);
  if (carteiraIds.length) await conn.query('DELETE FROM carteiras WHERE id IN (?)', [carteiraIds]);
  await conn.query('DELETE FROM propinas WHERE aluno_id = ?', [aluno.id]);
  await conn.query('DELETE FROM alunos WHERE id = ?', [aluno.id]);
  // Apaga também os links de senha (ON DELETE CASCADE)
  await conn.query('DELETE FROM usuarios WHERE id = ?', [aluno.usuario_id]);
};

const main = async () => {
  const [alunos] = await pool.query(
    `SELECT a.id, a.usuario_id, a.numero_matricula, u.nome, u.email,
            (SELECT COUNT(*) FROM propinas p WHERE p.aluno_id = a.id) AS propinas,
            (SELECT COUNT(*) FROM pagamentos pg JOIN propinas p ON p.id = pg.propina_id WHERE p.aluno_id = a.id) AS pagamentos,
            (SELECT COALESCE(SUM(saldo), 0) FROM carteiras c WHERE c.aluno_id = a.id) AS saldo
       FROM alunos a JOIN usuarios u ON u.id = a.usuario_id
      WHERE a.numero_matricula NOT REGEXP '^[0-9]{6}$'
      ORDER BY a.id`
  );

  if (alunos.length === 0) {
    console.log('✅ Não há estudantes com número de matrícula antigo.');
    return;
  }

  console.log(`${alunos.length} estudante(s) com número de matrícula antigo:\n`);
  for (const a of alunos) {
    console.log(`  • ${a.numero_matricula}  ${a.nome} (${a.email})`);
    console.log(`      ${a.propinas} propina(s), ${a.pagamentos} pagamento(s), saldo na carteira ${kz(a.saldo)}`);
  }
  const comSaldo = alunos.filter((a) => Number(a.saldo) > 0);
  if (comSaldo.length) {
    console.log(`\n⚠️  ${comSaldo.length} estudante(s) ainda têm saldo na carteira: esse dinheiro deixa de aparecer na tesouraria.`);
  }

  if (!APLICAR) {
    console.log('\nNada foi apagado (pré-visualização).');
    console.log('Para apagar:  npm run remover-matriculas-antigas:aplicar');
    return;
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const a of alunos) await apagarAluno(conn, a);
    await conn.commit();
    console.log(`\n✅ ${alunos.length} estudante(s) eliminado(s), com as propinas, pagamentos, carteira e movimentos.`);
  } catch (erro) {
    await conn.rollback();
    throw erro;
  } finally {
    conn.release();
  }
};

main()
  .catch((erro) => {
    console.error('❌ Erro:', erro.message, '— nada foi apagado.');
    process.exitCode = 1;
  })
  .finally(() => pool.end());
