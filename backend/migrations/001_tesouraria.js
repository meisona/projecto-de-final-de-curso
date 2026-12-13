/**
 * Migração: Módulo de Tesouraria + Carteira Digital
 *
 * Cria as tabelas `carteiras` e `movimentos_carteira` e o utilizador
 * tesoureiro por defeito (se ainda não existir nenhum).
 *
 * Executar a partir da pasta backend:
 *   npm run migrate:tesouraria
 *
 * Pode ser executada mais de uma vez sem problemas (idempotente).
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const pool = require('../config/database');
const { garantirPerfilTesoureiro } = require('./garantir-perfil-tesoureiro');

const SQL_CARTEIRAS = `
CREATE TABLE IF NOT EXISTS carteiras (
  id INT PRIMARY KEY AUTO_INCREMENT,
  aluno_id INT NOT NULL,
  saldo DECIMAL(12,2) NOT NULL DEFAULT 0,
  criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_carteiras_aluno (aluno_id),
  CONSTRAINT fk_carteiras_aluno FOREIGN KEY (aluno_id) REFERENCES alunos(id),
  CONSTRAINT chk_carteiras_saldo CHECK (saldo >= 0)
) ENGINE=InnoDB`;

const SQL_MOVIMENTOS = `
CREATE TABLE IF NOT EXISTS movimentos_carteira (
  id INT PRIMARY KEY AUTO_INCREMENT,
  carteira_id INT NOT NULL,
  tipo ENUM('credito', 'debito') NOT NULL,
  categoria VARCHAR(30) NOT NULL,
  valor DECIMAL(12,2) NOT NULL,
  saldo_anterior DECIMAL(12,2) NOT NULL,
  saldo_posterior DECIMAL(12,2) NOT NULL,
  metodo VARCHAR(30) NULL,
  referencia VARCHAR(40) NOT NULL,
  lote VARCHAR(40) NULL,
  descricao VARCHAR(255) NULL,
  propina_id INT NULL,
  pagamento_id INT NULL,
  usuario_id INT NULL,
  criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_movimentos_referencia (referencia),
  KEY idx_movimentos_carteira_data (carteira_id, criado_em),
  KEY idx_movimentos_data (criado_em),
  KEY idx_movimentos_categoria (categoria),
  KEY idx_movimentos_lote (lote),
  CONSTRAINT fk_movimentos_carteira FOREIGN KEY (carteira_id) REFERENCES carteiras(id),
  CONSTRAINT fk_movimentos_propina FOREIGN KEY (propina_id) REFERENCES propinas(id),
  CONSTRAINT fk_movimentos_pagamento FOREIGN KEY (pagamento_id) REFERENCES pagamentos(id),
  CONSTRAINT chk_movimentos_valor CHECK (valor > 0)
) ENGINE=InnoDB`;

const run = async () => {
  try {
    console.log('Migração: Tesouraria + Carteira Digital\n');

    await pool.query(SQL_CARTEIRAS);
    console.log('✓ Tabela carteiras');

    await pool.query(SQL_MOVIMENTOS);
    console.log('✓ Tabela movimentos_carteira');

    // Criar carteira (saldo 0) para todos os alunos que ainda não têm
    const [criadas] = await pool.query(
      `INSERT INTO carteiras (aluno_id, saldo)
       SELECT a.id, 0 FROM alunos a
       LEFT JOIN carteiras c ON c.aluno_id = a.id
       WHERE c.id IS NULL`
    );
    console.log(`✓ Carteiras criadas para alunos existentes: ${criadas.affectedRows}`);

    // A coluna usuarios.tipo tem de aceitar 'tesoureiro' (pode ser um ENUM)
    console.log(`✓ Perfil tesoureiro: ${await garantirPerfilTesoureiro(pool)}`);

    // Utilizador tesoureiro por defeito
    const [tesoureiros] = await pool.query(
      "SELECT id FROM usuarios WHERE tipo = 'tesoureiro' LIMIT 1"
    );
    const email = process.env.TESOUREIRO_EMAIL || 'tesouraria@ISPEKA.ao';
    const [emailUsado] = await pool.query('SELECT id, tipo FROM usuarios WHERE email = ?', [email]);

    if (tesoureiros.length === 0 && emailUsado.length > 0) {
      console.log(`! O e-mail ${email} já existe com o perfil '${emailUsado[0].tipo}'. Tesoureiro não criado.`);
      console.log('  Use: npm run criar-tesoureiro -- "Nome" outro@email "senha"');
    } else if (tesoureiros.length === 0) {
      const senha = process.env.TESOUREIRO_SENHA || 'Tesouraria@2026';
      const hash = await bcrypt.hash(senha, 10);
      await pool.query(
        "INSERT INTO usuarios (nome, email, senha, tipo, criado_em) VALUES (?, ?, ?, 'tesoureiro', NOW())",
        ['Tesouraria', email, hash]
      );
      console.log(`✓ Utilizador tesoureiro criado: ${email} / ${senha}`);
      console.log('  (altere a palavra-passe antes de usar em produção)');
    } else {
      console.log('✓ Já existe um utilizador tesoureiro');
    }

    console.log('\n✓ Migração concluída com sucesso!');
  } catch (error) {
    console.error('❌ Erro na migração:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

run();
