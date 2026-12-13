/**
 * Cria um aluno de teste completo: utilizador, aluno, carteira e propinas.
 *
 * Uso (a partir da pasta backend):
 *   npm run criar-aluno
 *   npm run criar-aluno -- "Nome Completo" email@aluno.ISPEKA.ao "senha" [curso_id] [meses] [manha|tarde|noite]
 *
 * Sem argumentos cria a "Maria Santos" (senha: password) no curso 1.
 * As propinas começam no mês actual e cobrem [meses] meses (por defeito 3),
 * com o valor de propina do curso e vencimento ao dia 10.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const pool = require('../config/database');
const { proximoNumero } = require('../services/estudantes');

const MESES = [
  'Janeiro', 'Fevereiro', 'Marco', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

const [
  nome = 'Maria Santos',
  email = 'maria.santos@aluno.ISPEKA.ao',
  senha = 'password',
  cursoArg = '1',
  mesesArg = '3',
  periodo = 'manha'
] = process.argv.slice(2);

const run = async () => {
  const cursoId = parseInt(cursoArg, 10);
  const quantidadeMeses = Math.min(Math.max(parseInt(mesesArg, 10) || 3, 0), 12);
  if (!['manha', 'tarde', 'noite'].includes(periodo)) {
    console.log('❌ Período inválido. Use: manha, tarde ou noite');
    process.exitCode = 1;
    return pool.end();
  }
  const conn = await pool.getConnection();

  try {
    const [existente] = await conn.query('SELECT id FROM usuarios WHERE email = ?', [email]);
    if (existente.length > 0) {
      console.log(`❌ Já existe um utilizador com o e-mail ${email}`);
      process.exitCode = 1;
      return;
    }

    const [cursos] = await conn.query('SELECT id, nome, valor_propina FROM cursos WHERE id = ?', [cursoId]);
    if (cursos.length === 0) {
      const [lista] = await conn.query('SELECT id, nome FROM cursos ORDER BY id');
      console.log(`❌ Curso ${cursoId} não existe. Cursos disponíveis:`);
      lista.forEach((c) => console.log(`   ${c.id} - ${c.nome}`));
      process.exitCode = 1;
      return;
    }
    const curso = cursos[0];

    await conn.beginTransaction();

    const hash = await bcrypt.hash(senha, 10);
    const [usuario] = await conn.query(
      "INSERT INTO usuarios (nome, email, senha, tipo, criado_em) VALUES (?, ?, ?, 'aluno', NOW())",
      [nome, email, hash]
    );

    // Número de estudante de 6 algarismos, a seguir ao último (como no registo pelo admin)
    const anoAtual = new Date().getFullYear();
    const matricula = await proximoNumero(conn);

    const [aluno] = await conn.query(
      `INSERT INTO alunos (usuario_id, numero_matricula, curso_id, periodo, ano_ingresso, ano_atual)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [usuario.insertId, matricula, curso.id, periodo, anoAtual]
    );

    await conn.query('INSERT INTO carteiras (aluno_id, saldo) VALUES (?, 0)', [aluno.insertId]);

    const hoje = new Date();
    const criadas = [];
    for (let i = 0; i < quantidadeMeses; i++) {
      const data = new Date(hoje.getFullYear(), hoje.getMonth() + i, 10);
      const mes = data.getMonth() + 1;
      const ano = data.getFullYear();
      const vencimento = `${ano}-${String(mes).padStart(2, '0')}-10`;
      const descricao = `Propina ${MESES[mes - 1]} ${ano}`;

      await conn.query(
        `INSERT INTO propinas
          (aluno_id, descricao, mes, ano_letivo, valor, multa, valor_total, data_vencimento,
           status, tem_multa, ativo, criado_em)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?, 'pendente', 0, 1, NOW())`,
        [aluno.insertId, descricao, mes, ano, curso.valor_propina, curso.valor_propina, vencimento]
      );
      criadas.push(`${descricao} (vence ${vencimento})`);
    }

    await conn.commit();

    console.log('✓ Aluno criado com sucesso\n');
    console.log(`   Nome:       ${nome}`);
    console.log(`   E-mail:     ${email}`);
    console.log(`   Senha:      ${senha}`);
    console.log(`   Matrícula:  ${matricula}`);
    console.log(`   Curso:      ${curso.nome} (${Number(curso.valor_propina).toLocaleString('pt-AO')} Kz/mês)`);
    console.log(`   Período:    ${{ manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' }[periodo]}`);
    console.log('   Carteira:   criada com saldo 0');
    console.log(`   Propinas:   ${criadas.length}`);
    criadas.forEach((p) => console.log(`     - ${p}`));
  } catch (error) {
    await conn.rollback().catch(() => {});
    console.error('❌ Erro:', error.message);
    if (/carteiras/.test(error.message)) {
      console.error('   Corra primeiro: npm run migrate:tesouraria');
    }
    process.exitCode = 1;
  } finally {
    conn.release();
    await pool.end();
  }
};

run();
