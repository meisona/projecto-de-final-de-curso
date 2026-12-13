/**
 * Regras de validação partilhadas (registo, perfil, senha).
 */
const PERIODOS = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TELEFONE_RE = /^\+?[0-9\s-]{9,20}$/;

const limpar = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : v);

/** Valida os dados pessoais editáveis. Devolve { erros, dados }. */
const validarDadosPessoais = ({ nome, email, telefone, endereco, periodo }, { periodoObrigatorio = true } = {}) => {
  const erros = {};
  const dados = {
    nome: limpar(nome || ''),
    email: limpar(email || '').toLowerCase(),
    telefone: limpar(telefone || '') || null,
    endereco: limpar(endereco || '') || null,
    periodo: periodo || null
  };

  if (dados.nome.length < 3 || dados.nome.length > 100) erros.nome = 'Indique o nome completo (3 a 100 caracteres)';
  if (!EMAIL_RE.test(dados.email) || dados.email.length > 100) erros.email = 'E-mail inválido';
  if (dados.telefone && !TELEFONE_RE.test(dados.telefone)) erros.telefone = 'Telefone inválido (ex.: 923 456 789)';
  if (dados.endereco && dados.endereco.length > 255) erros.endereco = 'Endereço demasiado longo (máx. 255)';
  if (dados.periodo && !PERIODOS[dados.periodo]) erros.periodo = 'Período inválido';
  if (!dados.periodo && periodoObrigatorio) erros.periodo = 'Escolha o período: manhã, tarde ou noite';

  return { erros, dados };
};

/** Regras da senha: mínimo 8 caracteres, pelo menos uma letra e um número. */
const validarSenha = (senha) => {
  if (typeof senha !== 'string' || senha.length < 8) return 'A senha deve ter pelo menos 8 caracteres';
  if (senha.length > 72) return 'A senha não pode ter mais de 72 caracteres';
  if (!/[A-Za-z]/.test(senha) || !/[0-9]/.test(senha)) return 'A senha deve ter letras e números';
  return null;
};

module.exports = { PERIODOS, validarDadosPessoais, validarSenha };
