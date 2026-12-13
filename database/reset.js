require('dotenv').config({ path: require('path').join(__dirname, '..', 'backend', '.env') });
const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

const resetDatabase = async () => {
  try {
    const connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      multipleStatements: true
    });

    try {
      console.log('Conectando ao banco: ' + (process.env.DB_HOST || 'localhost'));
      console.log('Deletando banco de dados...');
      await connection.query('DROP DATABASE IF EXISTS isuka_db');
      
      console.log('Lendo schema.sql...');
      const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
      
      console.log('Criando banco de dados e tabelas...');
      await connection.query(schema);
      
      console.log('✓ Banco de dados resetado com sucesso!');
      console.log('✓ Propinas foram inseridas automaticamente');
    } finally {
      await connection.end();
    }
  } catch (error) {
    console.error('❌ Erro ao resetar banco:', error.message);
    process.exit(1);
  }
};

resetDatabase();
