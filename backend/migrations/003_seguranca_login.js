/**
 * Migração: bloqueio após 3 tentativas falhadas + recuperação de senha por e-mail.
 *
 *  - usuarios.tentativas_falhadas  contador de senhas erradas seguidas
 *  - usuarios.bloqueado_em         preenchido quando a conta é bloqueada
 *  - redefinicoes_senha            pedidos de redefinição (só o hash do token é guardado)
 *
 * Executar a partir da pasta backend:
 *   npm run migrate:seguranca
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
    console.log('Migração: segurança do login\n');

    if (!(await colunaExiste('usuarios', 'tentativas_falhadas'))) {
      await pool.query('ALTER TABLE usuarios ADD COLUMN tentativas_falhadas INT NOT NULL DEFAULT 0');
      console.log('✓ Coluna usuarios.tentativas_falhadas criada');
    } else {
      console.log('✓ Coluna usuarios.tentativas_falhadas já existe');
    }

    if (!(await colunaExiste('usuarios', 'bloqueado_em'))) {
      await pool.query('ALTER TABLE usuarios ADD COLUMN bloqueado_em DATETIME NULL');
      console.log('✓ Coluna usuarios.bloqueado_em criada');
    } else {
      console.log('✓ Coluna usuarios.bloqueado_em já existe');
    }

    await pool.query(`
      CREATE TABLE IF NOT EXISTS redefinicoes_senha (
        id INT PRIMARY KEY AUTO_INCREMENT,
        usuario_id INT NOT NULL,
        token_hash CHAR(64) NOT NULL,
        expira_em DATETIME NOT NULL,
        usado_em DATETIME NULL,
        ip VARCHAR(45) NULL,
        criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uk_redefinicoes_token (token_hash),
        KEY idx_redefinicoes_usuario (usuario_id, criado_em),
        CONSTRAINT fk_redefinicoes_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
      ) ENGINE=InnoDB`);
    console.log('✓ Tabela redefinicoes_senha');

    console.log('\n✓ Migração concluída com sucesso!');
  } catch (error) {
    console.error('❌ Erro na migração:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

run();
