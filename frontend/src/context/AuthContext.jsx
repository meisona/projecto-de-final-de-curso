import { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';
import { marcarAcesso } from '../services/sessao';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    
    if (token && savedUser) {
      setUser(JSON.parse(savedUser));
    }
    setLoading(false);
  }, []);

  // Estudantes: número de estudante (/auth/login) · Tesouraria/admin: e-mail (/auth/login-interno)
  const login = async (identificador, senha, { interno = false } = {}) => {
    const response = await api.post(interno ? '/auth/login-interno' : '/auth/login', { identificador, senha });
    marcarAcesso(interno);
    const { token, user } = response.data;
    
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    setUser(user);
    
    return user;
  };

  // Actualiza os dados do utilizador em memória (ex.: depois de editar o perfil)
  const updateUser = (dados) => {
    setUser((atual) => {
      const novo = { ...atual, ...dados };
      localStorage.setItem('user', JSON.stringify(novo));
      return novo;
    });
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider');
  }
  return context;
}

