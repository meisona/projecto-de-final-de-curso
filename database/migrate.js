require('dotenv').config({ path: require('path').join(__dirname, '..', 'backend', '.env') });
const mysql = require('mysql2/promise');

const runMigration = async () => {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'isuka_db'
  });

  try {
    console.log('Executando migrations...\n');
    
    // Check if multa column exists
    const [rows] = await connection.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_NAME = 'propinas' AND COLUMN_NAME = 'multa' 
       AND TABLE_SCHEMA = DATABASE()`
    );

    if (rows.length === 0) {
      console.log('✓ Adicionando coluna multa...');
      await connection.query(
        `ALTER TABLE propinas ADD COLUMN multa DECIMAL(10,2) DEFAULT 0`
      );
    } else {
      console.log('✓ Coluna multa já existe');
    }

    // Check if valor_total column exists
    const [rows2] = await connection.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_NAME = 'propinas' AND COLUMN_NAME = 'valor_total' 
       AND TABLE_SCHEMA = DATABASE()`
    );

    if (rows2.length === 0) {
      console.log('✓ Adicionando coluna valor_total...');
      await connection.query(
        `ALTER TABLE propinas ADD COLUMN valor_total DECIMAL(10,2) NOT NULL DEFAULT 0`
      );
    } else {
      console.log('✓ Coluna valor_total já existe');
    }

    // Check if tem_multa column exists
    const [rows3] = await connection.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_NAME = 'propinas' AND COLUMN_NAME = 'tem_multa' 
       AND TABLE_SCHEMA = DATABASE()`
    );

    if (rows3.length === 0) {
      console.log('✓ Adicionando coluna tem_multa...');
      await connection.query(
        `ALTER TABLE propinas ADD COLUMN tem_multa TINYINT(1) DEFAULT 0`
      );
    } else {
      console.log('✓ Coluna tem_multa já existe');
    }

    // Check if ativo column exists
    const [rows4] = await connection.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_NAME = 'propinas' AND COLUMN_NAME = 'ativo' 
       AND TABLE_SCHEMA = DATABASE()`
    );

    if (rows4.length === 0) {
      console.log('✓ Adicionando coluna ativo...');
      await connection.query(
        `ALTER TABLE propinas ADD COLUMN ativo TINYINT(1) DEFAULT 1`
      );
    } else {
      console.log('✓ Coluna ativo já existe');
    }

    console.log('\n✓ Migrations completadas com sucesso!');
  } catch (error) {
    console.error('❌ Erro na migration:', error.message);
  } finally {
    await connection.end();
  }
};

runMigration();
