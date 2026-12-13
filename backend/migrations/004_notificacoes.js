/**
 * Migração: notificações da tesouraria (um estudante pagou propinas).
 *
 *  - notificacoes          uma por pagamento (lote de propinas)
 *  - notificacoes_lidas    o que cada tesoureiro já leu (estado individual)
 *
 * Executar a partir da pasta backend:
 *   npm run migrate:notificacoes
 *
 * Idempotente.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const pool = require('../config/database');

const run = async () => {
  try {
    console.log('Migração: notificações da tesouraria\n');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS notificacoes (
        id INT PRIMARY KEY AUTO_INCREMENT,
        tipo VARCHAR(30) NOT NULL,
        titulo VARCHAR(120) NOT NULL,
        mensagem VARCHAR(255) NOT NULL,
        valor DECIMAL(12,2) NULL,
        lote VARCHAR(40) NULL,
        aluno_id INT NULL,
        criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
        KEY idx_notificacoes_data (criado_em),
        CONSTRAINT fk_notificacoes_aluno FOREIGN KEY (aluno_id) REFERENCES alunos(id) ON DELETE SET NULL
      ) ENGINE=InnoDB`);
    console.log('✓ Tabela notificacoes');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS notificacoes_lidas (
        notificacao_id INT NOT NULL,
        usuario_id INT NOT NULL,
        lida_em DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (notificacao_id, usuario_id),
        CONSTRAINT fk_lidas_notificacao FOREIGN KEY (notificacao_id) REFERENCES notificacoes(id) ON DELETE CASCADE,
        CONSTRAINT fk_lidas_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
      ) ENGINE=InnoDB`);
    console.log('✓ Tabela notificacoes_lidas');

    console.log('\n✓ Migração concluída com sucesso!');
  } catch (error) {
    console.error('❌ Erro na migração:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

run();
