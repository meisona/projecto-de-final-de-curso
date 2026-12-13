/**
 * Migração 006: os estudantes passam a ser registados pelo administrador.
 *
 *  - usuarios.ativada_em        quando a conta foi activada (o estudante escolheu a senha).
 *                               As contas que já existem ficam activadas.
 *  - redefinicoes_senha.tipo    'redefinicao' (Recuperar senha) ou 'activacao' (conta nova)
 *
 * Executar a partir da pasta backend:
 *   npm run migrate:registo
 *
 * Idempotente.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const pool = require('../config/database');

const colunaExiste = async (tabela, coluna) => {
  const [rows] = await pool.query(
    `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tabela, coluna]
  );
  return rows.length > 0;
};

const run = async () => {
  try {
    console.log('Migração: registo de estudantes pelo administrador\n');

    if (!(await colunaExiste('usuarios', 'ativada_em'))) {
      // DEFAULT CURRENT_TIMESTAMP: as contas existentes (e as criadas por scripts) ficam activadas.
      // As contas criadas pelo admin gravam NULL até o estudante activar.
      await pool.query('ALTER TABLE usuarios ADD COLUMN ativada_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP');
      await pool.query('UPDATE usuarios SET ativada_em = COALESCE(criado_em, NOW()) WHERE ativada_em IS NULL');
      console.log('✓ Coluna usuarios.ativada_em criada (contas existentes activadas)');
    } else {
      console.log('✓ Coluna usuarios.ativada_em já existe');
    }

    if (!(await colunaExiste('redefinicoes_senha', 'tipo'))) {
      await pool.query(
        "ALTER TABLE redefinicoes_senha ADD COLUMN tipo VARCHAR(12) NOT NULL DEFAULT 'redefinicao' AFTER usuario_id"
      );
      console.log('✓ Coluna redefinicoes_senha.tipo criada');
    } else {
      console.log('✓ Coluna redefinicoes_senha.tipo já existe');
    }

    console.log('\n✓ Migração concluída. Os estudantes passam a ser registados em Admin → Estudantes.');
  } catch (error) {
    console.error('❌ Erro na migração:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

run();
