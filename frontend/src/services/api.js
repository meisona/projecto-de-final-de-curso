import axios from 'axios';
import { rotaLogin } from './sessao';

const api = axios.create({
  baseURL: 'http://localhost:5000/api'
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Sessão expirada/inválida -> voltar ao login.
    // Excepto nas rotas de autenticação (ex.: senha errada no login), onde o 401 é tratado no ecrã.
    const rotaAuth = /^\/auth\/(login|login-interno|recuperar-senha|redefinir-senha)/.test(error.config?.url || '');
    if (error.response?.status === 401 && !rotaAuth) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = rotaLogin();
    }
    return Promise.reject(error);
  }
);

export default api;

