/**
 * Envio de e-mails: escolha do fornecedor e integração com a API do Brevo.
 * O fetch é simulado: nenhum e-mail real é enviado nos testes.
 */
const carregar = (env = {}) => {
  delete process.env.BREVO_API_KEY;
  delete process.env.SMTP_HOST;
  delete process.env.EMAIL_REMETENTE;
  delete process.env.EMAIL_REMETENTE_NOME;
  Object.assign(process.env, env);
  let modulo;
  jest.isolateModules(() => {
    modulo = require('../../services/email');
  });
  return modulo;
};

const respostaFetch = (status, corpo) =>
  jest.fn(async () => ({ ok: status >= 200 && status < 300, status, json: async () => corpo }));

const fetchOriginal = global.fetch;
afterEach(() => {
  global.fetch = fetchOriginal;
  jest.restoreAllMocks();
});
afterAll(() => {
  delete process.env.BREVO_API_KEY;
  delete process.env.SMTP_HOST;
});

const BREVO = { BREVO_API_KEY: 'xkeysib-teste', EMAIL_REMETENTE: 'no-reply@ispeka.ao', EMAIL_REMETENTE_NOME: 'ISPEKA Teste' };

describe('Escolha do fornecedor', () => {
  test('sem configuração: modo de desenvolvimento, mostra na consola e não envia', async () => {
    const email = carregar();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    global.fetch = jest.fn();
    expect(email.fornecedorEmail()).toBeNull();
    expect(email.emailConfigurado()).toBe(false);
    expect(await email.enviarEmail({ para: 'a@b.ao', assunto: 'x', texto: 'y', html: 'z' })).toEqual({
      enviado: false,
      modo: 'consola'
    });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('com BREVO_API_KEY usa o Brevo (mesmo que também haja SMTP)', () => {
    const email = carregar({ ...BREVO, SMTP_HOST: 'smtp.exemplo.com' });
    expect(email.fornecedorEmail()).toBe('brevo');
    expect(email.emailConfigurado()).toBe(true);
  });

  test('só com SMTP_HOST usa SMTP', () => {
    expect(carregar({ SMTP_HOST: 'smtp-relay.brevo.com' }).fornecedorEmail()).toBe('smtp');
  });
});

describe('API do Brevo', () => {
  test('envia o pedido correcto e devolve o id da mensagem', async () => {
    const email = carregar(BREVO);
    global.fetch = respostaFetch(201, { messageId: '<abc@smtp-relay.mailin.fr>' });

    const r = await email.enviarEmailActivacao({
      para: 'ana@aluno.ispeka.ao',
      nome: 'Ana Fernandes',
      numero: '245490',
      link: 'http://localhost:3000/activar-conta?token=xyz',
      horas: 72
    });

    expect(r).toEqual({ enviado: true, modo: 'brevo', id: '<abc@smtp-relay.mailin.fr>' });
    const [url, opcoes] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(opcoes.method).toBe('POST');
    expect(opcoes.headers['api-key']).toBe('xkeysib-teste');

    const corpo = JSON.parse(opcoes.body);
    expect(corpo.sender).toEqual({ email: 'no-reply@ispeka.ao', name: 'ISPEKA Teste' });
    expect(corpo.to).toEqual([{ email: 'ana@aluno.ispeka.ao', name: 'Ana Fernandes' }]);
    expect(corpo.subject).toMatch(/Active a sua conta/);
    expect(corpo.htmlContent).toContain('245490');
    expect(corpo.htmlContent).toContain('activar-conta?token=xyz');
    expect(corpo.textContent).toContain('activar-conta?token=xyz');
  });

  test('o e-mail de redefinição também segue pelo Brevo', async () => {
    const email = carregar(BREVO);
    global.fetch = respostaFetch(201, { messageId: 'id-1' });
    await email.enviarEmailRedefinicao({ para: 'joao@aluno.ispeka.ao', nome: 'Joao', link: 'http://x/redefinir-senha?token=t', minutos: 30 });
    const corpo = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(corpo.subject).toMatch(/Redefinir/);
    expect(corpo.htmlContent).toContain('30 minutos');
  });

  test('sem EMAIL_REMETENTE explica o que falta (e não chama o Brevo)', async () => {
    const email = carregar({ BREVO_API_KEY: 'xkeysib-teste' });
    global.fetch = jest.fn();
    await expect(email.enviarEmail({ para: 'a@b.ao', assunto: 'x', texto: 'y', html: 'z' })).rejects.toThrow(/EMAIL_REMETENTE/);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test.each([
    [401, { code: 'unauthorized', message: 'Key not found' }, /Chave da API do Brevo inválida/],
    [400, { code: 'invalid_parameter', message: 'sender is not valid' }, /remetente .* não está validado/],
    [403, { code: 'unauthorized', message: 'We have detected you are using an unrecognised IP address' }, /IP/],
    [402, { code: 'not_enough_credits', message: 'Not enough credits' }, /créditos/],
    [429, { message: 'Too many requests' }, /Limite de envios/],
    [500, { message: 'Internal error' }, /recusou o e-mail \(500\)/]
  ])('erro %i do Brevo tem uma explicação clara', async (status, corpo, esperado) => {
    const email = carregar(BREVO);
    global.fetch = respostaFetch(status, corpo);
    const erro = await email.enviarEmail({ para: 'a@b.ao', assunto: 'x', texto: 'y', html: 'z' }).catch((e) => e);
    expect(erro).toBeInstanceOf(email.ErroEmail);
    expect(erro.message).toMatch(esperado);
    expect(erro.status).toBe(status);
  });

  test('sem ligação ao Brevo: erro claro', async () => {
    const email = carregar(BREVO);
    global.fetch = jest.fn(async () => {
      const e = new TypeError('fetch failed');
      e.cause = { code: 'ENOTFOUND' };
      throw e;
    });
    await expect(email.enviarEmail({ para: 'a@b.ao', assunto: 'x', texto: 'y', html: 'z' })).rejects.toThrow(
      /Não foi possível contactar o Brevo \(ENOTFOUND\)/
    );
  });
});
