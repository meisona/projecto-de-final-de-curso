/**
 * Define (ou altera) o número de estudante de um aluno.
 * O número de estudante é o que o aluno usa para entrar no Portal do Estudante.
 *
 * Uso:
 *   npm run definir-matricula -- "<aluno>" <novo número>
 *
 *   <aluno> pode ser o nome, o e-mail ou o número de estudante actual.
 *
 * Exemplos:
 *   npm run definir-matricula -- "Maria Santos" 245480
 *   npm run definir-matricula -- maria.santos@aluno.ISPEKA.ao 245480
 */
require('dotenv').config();
const pool = require('../config/database');

const normalizar = (valor) => String(valor || '').replace(/\s+/g, '').toUpperCase();

async function procurarAluno(termo) {
  const valor = String(termo).trim();
  const [rows] = await pool.query(
    `SELECT a.id, a.numero_matricula, u.nome, u.email
       FROM alunos a JOIN usuarios u ON u.id = a.usuario_id
      WHERE u.email = ? OR a.numero_matricula = ? OR u.nome = ?
      ORDER BY a.id`,
    [valor, normalizar(valor), valor]
  );
  if (rows.length) return rows;

  // Sem correspondência exacta: procurar por parte do nome
  const [parecidos] = await pool.query(
    `SELECT a.id, a.numero_matricula, u.nome, u.email
       FROM alunos a JOIN usuarios u ON u.id = a.usuario_id
      WHERE u.nome LIKE ? ORDER BY a.id`,
    [`%${valor}%`]
  );
  return parecidos;
}

async function main() {
  const [termo, novoBruto] = process.argv.slice(2);
  if (!termo || !novoBruto) {
    console.log('Uso: npm run definir-matricula -- "<nome, e-mail ou número actual>" <novo número>');
    console.log('Ex.: npm run definir-matricula -- "Maria Santos" 245480');
    process.exitCode = 1;
    return;
  }

  // Igual à forma como o login lê o número (sem espaços, maiúsculas)
  const novo = normalizar(novoBruto);
  if (!/^[A-Z0-9-]{4,20}$/.test(novo)) {
    console.log('❌ Número inválido: use 4 a 20 caracteres (letras, algarismos ou hífen).');
    process.exitCode = 1;
    return;
  }

  const alunos = await procurarAluno(termo);
  if (alunos.length === 0) {
    console.log(`❌ Nenhum aluno encontrado para "${termo}".`);
    console.log('   Para criar o aluno: npm run criar-aluno');
    process.exitCode = 1;
    return;
  }
  if (alunos.length > 1) {
    console.log(`⚠️  Há ${alunos.length} alunos para "${termo}". Indique o e-mail para escolher um:`);
    alunos.forEach((a) => console.log(`   - ${a.nome} · ${a.email} · ${a.numero_matricula}`));
    process.exitCode = 1;
    return;
  }

  const aluno = alunos[0];
  if (aluno.numero_matricula === novo) {
    console.log(`ℹ️  ${aluno.nome} já tem o número ${novo}. Nada a alterar.`);
    return;
  }

  const [emUso] = await pool.query(
    `SELECT u.nome FROM alunos a JOIN usuarios u ON u.id = a.usuario_id WHERE a.numero_matricula = ?`,
    [novo]
  );
  if (emUso.length) {
    console.log(`❌ O número ${novo} já pertence a ${emUso[0].nome}. Escolha outro.`);
    process.exitCode = 1;
    return;
  }

  await pool.query('UPDATE alunos SET numero_matricula = ? WHERE id = ?', [novo, aluno.id]);

  console.log('✅ Número de estudante actualizado');
  console.log(`   Aluno:     ${aluno.nome} (${aluno.email})`);
  console.log(`   Anterior:  ${aluno.numero_matricula}`);
  console.log(`   Novo:      ${novo}`);
  console.log('   Entrada:   Portal do Estudante → Número de estudante + a senha actual');
}

main()
  .catch((erro) => {
    console.error('❌ Erro:', erro.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
