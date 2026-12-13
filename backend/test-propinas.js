require('dotenv').config();
const pool = require('./config/database');

const testPropinas = async () => {
  try {
    console.log('Testando conexão ao banco...');
    
    // Teste 1: Verificar alunos
    const [alunos] = await pool.query('SELECT * FROM alunos');
    console.log('\n✓ Alunos no banco:', alunos.length);
    console.log(alunos);
    
    // Teste 2: Verificar propinas
    const [propinas] = await pool.query('SELECT * FROM propinas');
    console.log('\n✓ Propinas no banco:', propinas.length);
    console.log(propinas);
    
    // Teste 3: Verificar propinas do aluno 1
    const [propinaAluno1] = await pool.query(
      'SELECT * FROM propinas WHERE aluno_id = 1'
    );
    console.log('\n✓ Propinas do aluno 1:', propinaAluno1.length);
    console.log(propinaAluno1);
    
  } catch (error) {
    console.error('❌ Erro:', error.message);
  } finally {
    process.exit(0);
  }
};

testPropinas();
