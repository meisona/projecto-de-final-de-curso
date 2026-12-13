require('dotenv').config();
const pool = require('./config/database');

const checkAnderson = async () => {
  try {
    console.log('Verificando dados do Anderson...\n');
    
    // 1. Verificar usuário
    const [usuarios] = await pool.query(
      "SELECT * FROM usuarios WHERE email = 'meisonanderson28@gmail.com'"
    );
    
    if (usuarios.length === 0) {
      console.log('❌ Anderson não encontrado no banco');
      process.exit(1);
    }
    
    console.log('✓ Usuário Anderson encontrado:');
    console.log(JSON.stringify(usuarios[0], null, 2));
    
    // 2. Verificar aluno
    const [alunos] = await pool.query(
      'SELECT * FROM alunos WHERE usuario_id = ?',
      [usuarios[0].id]
    );
    
    if (alunos.length === 0) {
      console.log('❌ Anderson não tem perfil de aluno');
      process.exit(1);
    }
    
    console.log('\n✓ Perfil do aluno:');
    console.log(JSON.stringify(alunos[0], null, 2));
    
    // 3. Verificar propinas
    const [propinas] = await pool.query(
      'SELECT * FROM propinas WHERE aluno_id = ?',
      [alunos[0].id]
    );
    
    console.log(`\n✓ Propinas encontradas: ${propinas.length}`);
    if (propinas.length > 0) {
      console.log(JSON.stringify(propinas, null, 2));
    } else {
      console.log('❌ Nenhuma propina encontrada para Anderson');
    }
    
    // 4. Verificar propinas ativas
    const [ativas] = await pool.query(
      'SELECT * FROM propinas WHERE aluno_id = ? AND ativo = 1',
      [alunos[0].id]
    );
    
    console.log(`\n✓ Propinas ativas: ${ativas.length}`);
    if (ativas.length > 0) {
      console.log(JSON.stringify(ativas, null, 2));
    } else {
      console.log('⚠️ Nenhuma propina ativa para Anderson');
      console.log('\n💡 Ativando todas as propinas de Anderson...');
      
      await pool.query(
        'UPDATE propinas SET ativo = 1 WHERE aluno_id = ?',
        [alunos[0].id]
      );
      
      console.log('✓ Propinas ativadas!');
    }
    
  } catch (error) {
    console.error('❌ Erro:', error.message);
  } finally {
    process.exit(0);
  }
};

checkAnderson();
