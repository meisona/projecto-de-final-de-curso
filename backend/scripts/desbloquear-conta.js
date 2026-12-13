/**
 * Desbloqueia uma conta bloqueada por 3 tentativas de login falhadas.
 *
 * Uso (a partir da pasta backend):
 *   npm run desbloquear -- email@aluno.ISPEKA.ao
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const pool = require('../config/database');

const email = process.argv[2];

const run = async () => {
  if (!email) {
    console.log('Uso: npm run desbloquear -- email@aluno.ISPEKA.ao');
    process.exitCode = 1;
    return pool.end();
  }
  try {
    const [r] = await pool.query(
      'UPDATE usuarios SET bloqueado_em = NULL, tentativas_falhadas = 0 WHERE email = ?',
      [email]
    );
    console.log(r.affectedRows ? `✓ Conta ${email} desbloqueada` : `❌ Não existe nenhuma conta com o e-mail ${email}`);
  } catch (error) {
    console.error('❌ Erro:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

run();
