require('dotenv').config();
const pool = require('./config/database');

const addPropinaAtrasada = async () => {
  try {
    console.log('Adicionando propina atrasada para Anderson...\n');
    
    // Obter ID do Anderson
    const [usuarios] = await pool.query(
      "SELECT id FROM usuarios WHERE email = 'meisonanderson28@gmail.com'"
    );
    
    const usuarioId = usuarios[0].id;
    
    // Obter ID do aluno
    const [alunos] = await pool.query(
      'SELECT id FROM alunos WHERE usuario_id = ?',
      [usuarioId]
    );
    
    const alunoId = alunos[0].id;
    console.log('✓ Aluno encontrado com ID:', alunoId);
    
    // Adicionar propina atrasada (vencimento em 2024-01-10, com multa)
    await pool.query(
      `INSERT INTO propinas (aluno_id, descricao, mes, ano_letivo, valor, multa, valor_total, data_vencimento, status, tem_multa, ativo) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        alunoId,
        'Propina Março 2024',
        3,
        2024,
        45000.00,           // valor original
        6750.00,            // multa (15% de 45000)
        51750.00,           // valor total com multa
        '2024-03-10',       // vencimento no passado
        'pendente',
        1,                  // tem_multa = true
        1                   // ativo
      ]
    );
    
    console.log('✓ Propina atrasada criada!');
    console.log('  Valor: 45.000,00 AOA');
    console.log('  Multa: 6.750,00 AOA (15%)');
    console.log('  Total a pagar: 51.750,00 AOA');
    console.log('\nAnderson verá essa propina com a multa incluída no valor final.');
    
  } catch (error) {
    console.error('❌ Erro:', error.message);
  } finally {
    process.exit(0);
  }
};

addPropinaAtrasada();
