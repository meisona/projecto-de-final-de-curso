require('dotenv').config();
const axios = require('axios');

const testAPI = async () => {
  try {
    console.log('Testando API...\n');
    
    // 1. Login como aluno
    console.log('1️⃣ Fazendo login como aluno...');
    const loginRes = await axios.post('http://localhost:5000/api/auth/login', {
      email: 'joao.silva@aluno.ISPEKA.ao',
      senha: 'password'
    });
    
    const token = loginRes.data.token;
    console.log('✓ Login realizado. Token:', token.substring(0, 20) + '...\n');
    
    // 2. Carregar propinas
    console.log('2️⃣ Carregando propinas do aluno...');
    const propinaRes = await axios.get('http://localhost:5000/api/pagamentos/minhas-propinas', {
      headers: { Authorization: `Bearer ${token}` }
    });
    
    console.log('✓ Propinas carregadas:');
    console.log(JSON.stringify(propinaRes.data, null, 2));
    
  } catch (error) {
    console.error('❌ Erro:', error.response?.data || error.message);
    console.error('\nDetalhes do erro:', error.config?.url);
  }
};

testAPI();
