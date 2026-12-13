require('dotenv').config();
const pool = require('./config/database');

const updatePropinas2026 = async () => {
  try {
    console.log('Atualizando propinas para 2026...\n');
    
    // Obter ID do Anderson
    const [usuarios] = await pool.query(
      "SELECT id FROM usuarios WHERE email = 'meisonanderson28@gmail.com'"
    );
    
    if (usuarios.length === 0) {
      console.log('❌ Anderson não encontrado');
      process.exit(1);
    }
    
    const usuarioId = usuarios[0].id;
    
    // Obter ID do aluno
    const [alunos] = await pool.query(
      'SELECT id FROM alunos WHERE usuario_id = ?',
      [usuarioId]
    );
    
    const alunoId = alunos[0].id;
    console.log('✓ Aluno encontrado com ID:', alunoId);
    
    // Deletar propinas antigas
    await pool.query('DELETE FROM propinas WHERE aluno_id = ?', [alunoId]);
    console.log('✓ Propinas antigas removidas');
    
    // Criar 12 propinas com datas de 2026
    const meses = [
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
      'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ];
    
    const hojeData = new Date();
    console.log(`\n📅 Data atual: ${hojeData.toLocaleDateString('pt-AO')}`);
    
    for (let i = 0; i < meses.length; i++) {
      const mes = i + 1;
      const descricao = `Propina ${meses[i]} 2026`;
      
      // Criar vencimento para o dia 10 de cada mês
      const vencimento = new Date(2026, i, 10);
      const dataVencimento = vencimento.toISOString().split('T')[0];
      
      // Ativo apenas janeiro e fevereiro (e meses já vencidos se houver)
      const estaVencido = hojeData > vencimento;
      const ativo = mes <= 2 || estaVencido ? 1 : 0;
      
      // Se está vencido, aplica multa
      const temMulta = estaVencido ? 1 : 0;
      const multa = estaVencido ? 45000 * 0.15 : 0;
      const valorTotal = estaVencido ? 45000 + multa : 45000;
      
      await pool.query(
        `INSERT INTO propinas (aluno_id, descricao, mes, ano_letivo, valor, multa, valor_total, data_vencimento, status, tem_multa, ativo) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          alunoId,
          descricao,
          mes,
          2026,
          45000.00,
          multa,
          valorTotal,
          dataVencimento,
          'pendente',
          temMulta,
          ativo
        ]
      );
      
      const status = estaVencido ? '⏰ VENCIDO (com multa)' : ativo ? '✓ Ativo' : '⏳ Futuro';
      console.log(`  ${meses[i].padEnd(12)} - Vencimento: ${dataVencimento} - ${status}`);
    }
    
    console.log('\n✓ 12 propinas criadas para Anderson em 2026!');
    console.log('\nResumo:');
    console.log('  • Janeiro 2026: Ativo (sem multa - ainda não venceu)');
    console.log('  • Fevereiro 2026: Ativo (sem multa - ainda não venceu)');
    console.log('  • Demais meses: Inativos até serem ativados pelo admin');
    
  } catch (error) {
    console.error('❌ Erro:', error.message);
  } finally {
    process.exit(0);
  }
};

updatePropinas2026();
