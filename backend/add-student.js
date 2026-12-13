require('dotenv').config();
const pool = require('./config/database');
const bcrypt = require('bcryptjs');

const addStudent = async () => {
  try {
    console.log('Criando aluno Anderson...\n');
    
    // Hash da senha: password
    const senhaHash = '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi';
    
    // 1. Criar usuário
    const [usuarioResult] = await pool.query(
      'INSERT INTO usuarios (nome, email, senha, tipo) VALUES (?, ?, ?, ?)',
      ['Anderson Silva', 'anderson.silva@aluno.ISPEKA.ao', senhaHash, 'aluno']
    );
    
    const usuarioId = usuarioResult.insertId;
    console.log('✓ Usuário criado com ID:', usuarioId);
    
    // 2. Criar aluno
    const [alunoResult] = await pool.query(
      `INSERT INTO alunos (usuario_id, numero_matricula, bi, telefone, curso_id, ano_ingresso, ano_atual) 
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [usuarioId, 'ISPEKA20240002', '123456789LA050', '923456790', 2, 2024, 2]
    );
    
    const alunoId = alunoResult.insertId;
    console.log('✓ Aluno criado com ID:', alunoId);
    
    // 3. Criar propinas para Anderson
    const meses = [
      { mes: 1, desc: 'Janeiro' },
      { mes: 2, desc: 'Fevereiro' },
      { mes: 3, desc: 'Março' },
      { mes: 4, desc: 'Abril' },
      { mes: 5, desc: 'Maio' },
      { mes: 6, desc: 'Junho' },
    ];
    
    for (const m of meses) {
      const vencimento = new Date(2024, m.mes - 1, 10).toISOString().split('T')[0];
      const ativo = m.mes <= 2 ? 1 : 0; // Apenas janeiro e fevereiro ativos
      
      await pool.query(
        `INSERT INTO propinas (aluno_id, descricao, mes, ano_letivo, valor, multa, valor_total, data_vencimento, status, tem_multa, ativo) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          alunoId,
          `Propina ${m.desc} 2024`,
          m.mes,
          2024,
          40000.00,
          0,
          40000.00,
          vencimento,
          'pendente',
          0,
          ativo
        ]
      );
    }
    
    console.log('✓ Propinas criadas para Anderson');
    console.log('\n📋 Dados de acesso do Anderson:');
    console.log('   Email: anderson.silva@aluno.ISPEKA.ao');
    console.log('   Senha: password');
    
  } catch (error) {
    console.error('❌ Erro:', error.message);
  } finally {
    process.exit(0);
  }
};

addStudent();
