require('dotenv').config();
const pool = require('./config/database');

const addPropinasPraAnderson = async () => {
  try {
    console.log('Adicionando propinas para Anderson...\n');
    
    // 1. Obter ID do Anderson
    const [usuarios] = await pool.query(
      "SELECT id FROM usuarios WHERE email = 'meisonanderson28@gmail.com'"
    );
    
    if (usuarios.length === 0) {
      console.log('❌ Anderson não encontrado');
      process.exit(1);
    }
    
    const usuarioId = usuarios[0].id;
    console.log('✓ Usuário encontrado com ID:', usuarioId);
    
    // 2. Obter ID do aluno
    const [alunos] = await pool.query(
      'SELECT id FROM alunos WHERE usuario_id = ?',
      [usuarioId]
    );
    
    if (alunos.length === 0) {
      console.log('❌ Anderson não tem perfil de aluno');
      process.exit(1);
    }
    
    const alunoId = alunos[0].id;
    console.log('✓ Aluno encontrado com ID:', alunoId);
    
    // 3. Deletar propinas antigas se existirem
    await pool.query('DELETE FROM propinas WHERE aluno_id = ?', [alunoId]);
    console.log('✓ Propinas antigas removidas');
    
    // 4. Criar 12 propinas (um por mês)
    const meses = [
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
      'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ];
    
    for (let i = 0; i < meses.length; i++) {
      const mes = i + 1;
      const descricao = `Propina ${meses[i]} 2024`;
      const vencimento = new Date(2024, i, 10).toISOString().split('T')[0];
      
      // Primeiros 2 meses ativos, resto inativo
      const ativo = mes <= 2 ? 1 : 0;
      
      await pool.query(
        `INSERT INTO propinas (aluno_id, descricao, mes, ano_letivo, valor, multa, valor_total, data_vencimento, status, tem_multa, ativo) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          alunoId,
          descricao,
          mes,
          2024,
          45000.00,
          0,
          45000.00,
          vencimento,
          'pendente',
          0,
          ativo
        ]
      );
    }
    
    console.log('\n✓ 12 propinas criadas para Anderson!');
    console.log('✓ Meses ativos: Janeiro e Fevereiro');
    console.log('✓ Outros meses podem ser ativados pelo admin em /admin/propinas');
    
  } catch (error) {
    console.error('❌ Erro:', error.message);
  } finally {
    process.exit(0);
  }
};

addPropinasPraAnderson();
