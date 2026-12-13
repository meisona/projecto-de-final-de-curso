// Lembra qual login foi usado neste dispositivo, para voltar ao mesmo
// depois de sair ou quando a sessão expira.
const CHAVE = 'acesso';

export const ROTA_LOGIN_ESTUDANTE = '/login';
export const ROTA_LOGIN_INTERNO = '/acesso-interno';

export const marcarAcesso = (interno) => localStorage.setItem(CHAVE, interno ? 'interno' : 'estudante');

export const rotaLogin = () =>
  localStorage.getItem(CHAVE) === 'interno' ? ROTA_LOGIN_INTERNO : ROTA_LOGIN_ESTUDANTE;
