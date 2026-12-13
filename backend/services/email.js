/**
 * Envio de e-mails.
 *
 * Três modos, escolhidos automaticamente pela configuração no backend/.env:
 *
 *  1. Brevo — API transaccional (recomendado: HTTPS, não depende das portas SMTP)
 *       BREVO_API_KEY=xkeysib-...
 *       EMAIL_REMETENTE=no-reply@ispeka.ao        (remetente verificado no Brevo)
 *       EMAIL_REMETENTE_NOME=ISPEKA
 *
 *  2. SMTP (qualquer servidor, incluindo o SMTP do Brevo: smtp-relay.brevo.com, porta 587)
 *       SMTP_HOST=smtp-relay.brevo.com
 *       SMTP_PORT=587
 *       SMTP_SECURE=false          (true só para a porta 465)
 *       SMTP_USER=login-smtp@smtp-brevo.com
 *       SMTP_PASS=chave-smtp
 *       SMTP_FROM="ISPEKA <no-reply@ispeka.ao>"
 *
 *  3. Sem configuração: modo de desenvolvimento. O e-mail não é enviado e o conteúdo
 *     (com o link) aparece na consola do backend.
 */
const nodemailer = require('nodemailer');

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
const TEMPO_LIMITE_MS = 15000;

/** 'brevo' | 'smtp' | null */
const fornecedor = () => {
  if (process.env.BREVO_API_KEY) return 'brevo';
  if (process.env.SMTP_HOST) return 'smtp';
  return null;
};
const configurado = () => fornecedor() !== null;

let transporte = null;
const obterTransporte = () => {
  if (!transporte) {
    transporte = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      connectionTimeout: TEMPO_LIMITE_MS
    });
  }
  return transporte;
};

/** Erro de envio com uma explicação em português do que corrigir. */
class ErroEmail extends Error {
  constructor(message, { status = null, detalhe = null } = {}) {
    super(message);
    this.name = 'ErroEmail';
    this.status = status;
    this.detalhe = detalhe;
  }
}

const explicarErroBrevo = (status, corpo) => {
  const texto = `${corpo?.code || ''} ${corpo?.message || ''}`.toLowerCase();
  if (status === 401) return 'Chave da API do Brevo inválida (BREVO_API_KEY). Gere uma nova em Brevo → SMTP & API → API Keys.';
  if (status === 403 && texto.includes('ip')) {
    return 'O Brevo recusou o pedido porque o endereço IP deste servidor não está autorizado (Brevo → Segurança → IPs autorizados).';
  }
  if (status === 403) return 'O Brevo recusou o pedido. Verifique se a conta está activa e se a chave tem permissão para e-mails transaccionais.';
  if (texto.includes('sender')) {
    return `O remetente "${process.env.EMAIL_REMETENTE}" não está validado no Brevo (Brevo → Remetentes, domínios e IPs).`;
  }
  if (status === 402) return 'A conta do Brevo não tem créditos de envio disponíveis.';
  if (status === 429) return 'Limite de envios do Brevo atingido. Tente novamente mais tarde.';
  return `O Brevo recusou o e-mail (${status}): ${corpo?.message || 'erro desconhecido'}`;
};

/** Envio pela API transaccional do Brevo. */
const enviarBrevo = async ({ para, nome, assunto, texto, html }) => {
  const remetente = process.env.EMAIL_REMETENTE;
  if (!remetente) {
    throw new ErroEmail('Falta EMAIL_REMETENTE no .env (o endereço remetente validado no Brevo).');
  }

  let resposta;
  try {
    resposta = await fetch(BREVO_URL, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': process.env.BREVO_API_KEY
      },
      body: JSON.stringify({
        sender: { email: remetente, name: process.env.EMAIL_REMETENTE_NOME || 'ISPEKA' },
        to: [{ email: para, ...(nome ? { name: nome } : {}) }],
        subject: assunto,
        htmlContent: html,
        textContent: texto,
        tags: ['ispeka-propinas']
      }),
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS)
    });
  } catch (erro) {
    const causa = erro.name === 'TimeoutError' ? 'o Brevo não respondeu a tempo' : erro.cause?.code || erro.message;
    throw new ErroEmail(`Não foi possível contactar o Brevo (${causa}). Verifique a ligação à Internet do servidor.`);
  }

  const corpo = await resposta.json().catch(() => ({}));
  if (!resposta.ok) {
    throw new ErroEmail(explicarErroBrevo(resposta.status, corpo), { status: resposta.status, detalhe: corpo });
  }
  return { enviado: true, modo: 'brevo', id: corpo.messageId || null };
};

const escapar = (t) =>
  String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Modelo HTML com as cores do ISPEKA. */
const modelo = ({ titulo, paragrafos, botao, rodape }) => `<!DOCTYPE html>
<html lang="pt"><body style="margin:0;background:#f6f3e6;font-family:Segoe UI,Roboto,Arial,sans-serif;color:#1f2937">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb">
        <tr><td style="height:4px;background:linear-gradient(90deg,#f04a0a 0 28%,#3e753e 28% 100%);background-color:#3e753e"></td></tr>
        <tr><td style="padding:24px 28px 8px">
          <p style="margin:0;font-size:20px;font-weight:800;color:#2a502b;letter-spacing:.5px">ISPEKA</p>
          <p style="margin:2px 0 0;font-size:12px;color:#6b7280">Instituto Superior Politécnico Kalandula de Angola</p>
        </td></tr>
        <tr><td style="padding:16px 28px 8px">
          <h1 style="margin:0 0 12px;font-size:18px;color:#111827">${escapar(titulo)}</h1>
          ${paragrafos.map((p) => `<p style="margin:0 0 12px;font-size:14px;line-height:1.55">${p}</p>`).join('')}
          ${
            botao
              ? `<p style="margin:20px 0"><a href="${escapar(botao.url)}" style="display:inline-block;background:#336234;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:8px">${escapar(botao.texto)}</a></p>
                 <p style="margin:0 0 12px;font-size:12px;color:#6b7280">Se o botão não funcionar, copie este endereço para o browser:<br><span style="word-break:break-all;color:#336234">${escapar(botao.url)}</span></p>`
              : ''
          }
        </td></tr>
        <tr><td style="padding:12px 28px 24px;border-top:1px solid #f1f1f1;font-size:11px;color:#9ca3af">${rodape}</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

/**
 * Envia um e-mail pelo fornecedor configurado. Sem configuração mostra-o na consola.
 * Devolve { enviado: boolean, modo: 'brevo' | 'smtp' | 'consola', id? }.
 */
const enviarEmail = async ({ para, nome = null, assunto, texto, html }) => {
  const modo = fornecedor();

  if (!modo) {
    console.log('\n──────── E-MAIL (modo de desenvolvimento: envio de e-mail não configurado) ────────');
    console.log(`Para:    ${para}`);
    console.log(`Assunto: ${assunto}\n`);
    console.log(texto);
    console.log('──────────────────────────────────────────────────────────────────────────────────\n');
    return { enviado: false, modo: 'consola' };
  }

  if (modo === 'brevo') return enviarBrevo({ para, nome, assunto, texto, html });

  const info = await obterTransporte().sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: nome ? { name: nome, address: para } : para,
    subject: assunto,
    text: texto,
    html
  });
  return { enviado: true, modo: 'smtp', id: info?.messageId || null };
};

/** E-mail com o link para redefinir a senha. */
const enviarEmailRedefinicao = ({ para, nome, link, minutos }) =>
  enviarEmail({
    para,
    nome,
    assunto: 'ISPEKA — Redefinir a sua senha',
    texto:
      `Olá ${nome},\n\n` +
      `Recebemos um pedido para redefinir a senha da sua conta no Sistema de Pagamento de Propinas do ISPEKA.\n\n` +
      `Abra este link para escolher uma nova senha (válido durante ${minutos} minutos):\n${link}\n\n` +
      `Se não foi você que fez o pedido, ignore este e-mail: a sua senha não será alterada.\n`,
    html: modelo({
      titulo: 'Redefinir a sua senha',
      paragrafos: [
        `Olá ${escapar(nome)},`,
        'Recebemos um pedido para redefinir a senha da sua conta no Sistema de Pagamento de Propinas.',
        `Clique no botão abaixo para escolher uma nova senha. O link é válido durante <strong>${minutos} minutos</strong> e só pode ser usado uma vez.`
      ],
      botao: { texto: 'Redefinir senha', url: link },
      rodape: 'Se não foi você que fez este pedido, ignore este e-mail: a sua senha não será alterada.'
    })
  });

/** E-mail de boas-vindas com o link para o estudante activar a conta e escolher a senha. */
const enviarEmailActivacao = ({ para, nome, numero, link, horas }) =>
  enviarEmail({
    para,
    nome,
    assunto: 'ISPEKA — Active a sua conta de estudante',
    texto:
      `Olá ${nome},\n\n` +
      `A secretaria do ISPEKA criou a sua conta no Sistema de Pagamento de Propinas.\n\n` +
      `Número de estudante: ${numero}\n\n` +
      `Abra este link para activar a conta e escolher a sua senha (válido durante ${horas} horas):\n${link}\n\n` +
      `Depois, entre no Portal do Estudante com o número de estudante e a senha que escolheu.\n` +
      `Se não reconhece este registo, ignore este e-mail e contacte a secretaria.\n`,
    html: modelo({
      titulo: 'Active a sua conta de estudante',
      paragrafos: [
        `Olá ${escapar(nome)},`,
        'A secretaria do ISPEKA criou a sua conta no Sistema de Pagamento de Propinas.',
        `O seu número de estudante é <strong style="font-size:16px;letter-spacing:1px">${escapar(numero)}</strong> — é com ele que vai entrar no portal.`,
        `Clique no botão abaixo para activar a conta e escolher a sua senha. O link é válido durante <strong>${horas} horas</strong> e só pode ser usado uma vez.`
      ],
      botao: { texto: 'Activar a minha conta', url: link },
      rodape: 'Se não reconhece este registo, ignore este e-mail e contacte a secretaria do ISPEKA.'
    })
  });

/** E-mail de activação para um funcionário da tesouraria registado pelo administrador. */
const enviarEmailActivacaoFuncionario = ({ para, nome, link, horas, entrada }) =>
  enviarEmail({
    para,
    nome,
    assunto: 'ISPEKA — Active a sua conta da Tesouraria',
    texto:
      `Olá ${nome},\n\n` +
      `O administrador do ISPEKA criou a sua conta de funcionário da Tesouraria no Sistema de Pagamento de Propinas.\n\n` +
      `Abra este link para activar a conta e escolher a sua senha (válido durante ${horas} horas):\n${link}\n\n` +
      `Depois, entre com o seu e-mail (${para}) e a senha que escolheu em:\n${entrada}\n\n` +
      `Se não reconhece este registo, ignore este e-mail e contacte o administrador.\n`,
    html: modelo({
      titulo: 'Active a sua conta da Tesouraria',
      paragrafos: [
        `Olá ${escapar(nome)},`,
        'O administrador do ISPEKA criou a sua conta de funcionário da <strong>Tesouraria</strong> no Sistema de Pagamento de Propinas.',
        `Clique no botão abaixo para activar a conta e escolher a sua senha. O link é válido durante <strong>${horas} horas</strong> e só pode ser usado uma vez.`,
        `Depois, entre com o seu e-mail <strong>${escapar(para)}</strong> em <a href="${escapar(entrada)}" style="color:#336234">${escapar(entrada)}</a>.`
      ],
      botao: { texto: 'Activar a minha conta', url: link },
      rodape: 'Se não reconhece este registo, ignore este e-mail e contacte o administrador do ISPEKA.'
    })
  });

module.exports = {
  enviarEmailActivacaoFuncionario,
  enviarEmail,
  enviarEmailRedefinicao,
  enviarEmailActivacao,
  emailConfigurado: configurado,
  fornecedorEmail: fornecedor,
  ErroEmail
};
