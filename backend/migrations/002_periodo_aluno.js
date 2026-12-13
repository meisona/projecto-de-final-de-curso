/**
 * Migração: período de estudo do aluno (manhã, tarde ou noite).
 *
 * Executar a partir da pasta backend:
 *   npm run migrate:periodo
 *
 * Os alunos existentes ficam com o período por definir (NULL) e
 * podem preenchê-lo no "Meu Perfil". Idempotente.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const pool = require('../config/database');

const run = async () => {
  try {
    console.log('Migração: período do aluno\n');

    const [colunas] = await pool.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'alunos' AND COLUMN_NAME = 'periodo'`
    );

    if (colunas.length === 0) {
      await pool.query(
        "ALTER TABLE alunos ADD COLUMN periodo ENUM('manha', 'tarde', 'noite') NULL AFTER curso_id"
      );
      console.log('✓ Coluna alunos.periodo criada');
    } else {
      console.log('✓ Coluna alunos.periodo já existe');
    }

    const [[{ semPeriodo }]] = await pool.query('SELECT COUNT(*) AS semPeriodo FROM alunos WHERE periodo IS NULL');
    console.log(`✓ Alunos sem período definido: ${semPeriodo} (podem preencher no "Meu Perfil")`);
    console.log('\n✓ Migração concluída com sucesso!');
  } catch (error) {
    console.error('❌ Erro na migração:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

run();
