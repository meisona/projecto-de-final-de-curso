/**
 * Migração 007: carregamentos só por Multicaixa Express, com o telemóvel associado.
 *
 *  - movimentos_carteira.telefone   telemóvel do Multicaixa Express usado no carregamento
 *                                   (guardado só para auditoria; não aparece nos ecrãs)
 *
 * Executar a partir da pasta backend:
 *   npm run migrate:express
 *
 * Idempotente.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const pool = require('../config/database');

const run = async () => {
  try {
    console.log('Migração: telemóvel do Multicaixa Express nos carregamentos\n');
    const [col] = await pool.query(
      `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'movimentos_carteira' AND COLUMN_NAME = 'telefone'`
    );
    if (col.length === 0) {
      await pool.query('ALTER TABLE movimentos_carteira ADD COLUMN telefone VARCHAR(15) NULL AFTER metodo');
      console.log('✓ Coluna movimentos_carteira.telefone criada');
    } else {
      console.log('✓ Coluna movimentos_carteira.telefone já existe');
    }
    // Por segurança, o telemóvel não aparece nas descrições dos movimentos
    const [r] = await pool.query(
      `UPDATE movimentos_carteira SET descricao = 'Carregamento via Multicaixa Express'
        WHERE descricao LIKE 'Carregamento via Multicaixa Express (%'`
    );
    if (r.affectedRows) console.log(`✓ Telemóvel retirado da descrição de ${r.affectedRows} movimento(s)`);
    console.log('\n✓ Migração concluída com sucesso!');
  } catch (error) {
    console.error('❌ Erro na migração:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

run();
