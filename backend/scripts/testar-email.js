/**
 * Envia um e-mail de teste com a configuração do backend/.env (Brevo ou SMTP).
 *
 * Uso (a partir da pasta backend):
 *   npm run testar-email nome@exemplo.com
 *   node scripts/testar-email.js nome@exemplo.com
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { enviarEmail, fornecedorEmail } = require('../services/email');

const DESCRICAO = {
  brevo: 'Brevo (API transaccional)',
  smtp: `SMTP (${process.env.SMTP_HOST}:${process.env.SMTP_PORT || 587})`
};

const main = async () => {
  const para = process.argv[2];
  if (!para || !para.includes('@')) {
    console.log('Uso: npm run testar-email nome@exemplo.com');
    process.exitCode = 1;
    return;
  }

  const modo = fornecedorEmail();
  if (!modo) {
    console.log('⚠️  Envio de e-mail não configurado: o sistema está em modo de desenvolvimento.');
    console.log('   Para o Brevo, acrescente ao backend/.env:');
    console.log('     BREVO_API_KEY=xkeysib-...');
    console.log('     EMAIL_REMETENTE=endereco-validado@seu-dominio');
    console.log('     EMAIL_REMETENTE_NOME=ISPEKA');
    process.exitCode = 1;
    return;
  }

  console.log(`A enviar por ${DESCRICAO[modo]}…`);
  if (modo === 'brevo') console.log(`Remetente: ${process.env.EMAIL_REMETENTE_NOME || 'ISPEKA'} <${process.env.EMAIL_REMETENTE || '(em falta)'}>`);
  console.log(`Para: ${para}\n`);

  try {
    const r = await enviarEmail({
      para,
      assunto: 'ISPEKA — E-mail de teste',
      texto: 'Este é um e-mail de teste do Sistema de Pagamento de Propinas do ISPEKA. Se o recebeu, o envio está configurado correctamente.',
      html:
        '<p style="font-family:Arial,sans-serif">Este é um e-mail de teste do <strong>Sistema de Pagamento de Propinas do ISPEKA</strong>.</p>' +
        '<p style="font-family:Arial,sans-serif">Se o recebeu, o envio está configurado correctamente. ✅</p>'
    });
    console.log(`✅ E-mail aceite pelo ${modo === 'brevo' ? 'Brevo' : 'servidor SMTP'}${r.id ? ` (id: ${r.id})` : ''}.`);
    console.log('   Verifique a caixa de entrada (e a pasta de spam). No Brevo pode ver o envio em Transactional → Logs.');
  } catch (erro) {
    console.log(`❌ ${erro.message}`);
    if (erro.detalhe) console.log('   Resposta do Brevo:', JSON.stringify(erro.detalhe));
    process.exitCode = 1;
  }
};

main();
