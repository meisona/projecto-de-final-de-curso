/**
 * Cria (ou promove) um utilizador com o perfil de tesoureiro.
 *
 * Uso (a partir da pasta backend):
 *   node scripts/criar-tesoureiro.js "Nome Completo" email@ISPEKA.ao "PalavraPasse"
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const pool = require('../config/database');
const { garantirPerfilTesoureiro } = require('../migrations/garantir-perfil-tesoureiro');

const [nome, email, senha] = process.argv.slice(2);

const run = async () => {
  if (!nome || !email || !senha) {
    console.log('Uso: node scripts/criar-tesoureiro.js "Nome" email "senha"');
    process.exitCode = 1;
    return pool.end();
  }

  try {
    await garantirPerfilTesoureiro(pool);
    const hash = await bcrypt.hash(senha, 10);
    const [existente] = await pool.query('SELECT id, tipo FROM usuarios WHERE email = ?', [email]);

    if (existente.length > 0) {
      await pool.query(
        "UPDATE usuarios SET nome = ?, senha = ?, tipo = 'tesoureiro', atualizado_em = NOW() WHERE id = ?",
        [nome, hash, existente[0].id]
      );
      console.log(`✓ Utilizador ${email} actualizado para o perfil tesoureiro (antes: ${existente[0].tipo})`);
    } else {
      await pool.query(
        "INSERT INTO usuarios (nome, email, senha, tipo, criado_em) VALUES (?, ?, ?, 'tesoureiro', NOW())",
        [nome, email, hash]
      );
      console.log(`✓ Tesoureiro criado: ${email}`);
    }
  } catch (error) {
    console.error('❌ Erro:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

run();
