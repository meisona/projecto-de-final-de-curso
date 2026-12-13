/**
 * Variáveis de ambiente dos testes (corre antes de cada ficheiro de testes).
 * Usa SEMPRE uma base de dados de teste separada: nunca a base verdadeira.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

process.env.NODE_ENV = 'test';
process.env.DB_NAME = process.env.DB_NAME_TESTE || 'isuka_db_teste';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'segredo-dos-testes';
process.env.FRONTEND_URL = 'http://localhost:3000';
// Nunca enviar e-mails reais durante os testes
delete process.env.SMTP_HOST;
delete process.env.BREVO_API_KEY;

if (!process.env.DB_NAME.endsWith('_teste')) {
  throw new Error(`Por segurança, a base de dados dos testes tem de terminar em "_teste" (actual: ${process.env.DB_NAME})`);
}
