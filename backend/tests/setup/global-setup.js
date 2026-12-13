/**
 * Corre uma vez antes de todos os testes:
 * recria a base de dados de teste a partir do database/schema.sql.
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

module.exports = async () => {
  require('./env');
  const nome = process.env.DB_NAME;

  const sql = fs
    .readFileSync(path.join(__dirname, '..', '..', '..', 'database', 'schema.sql'), 'utf8')
    .replace(/CREATE DATABASE IF NOT EXISTS \w+;/i, '')
    .replace(/USE \w+;/i, '');

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true
  });
  try {
    await conn.query(`DROP DATABASE IF EXISTS \`${nome}\`; CREATE DATABASE \`${nome}\`; USE \`${nome}\`;`);
    await conn.query(sql);
  } finally {
    await conn.end();
  }
};
