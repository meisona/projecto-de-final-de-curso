import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { IconeUtilizador, IconeEmail, IconeCadeado, IconeEntrar, IconeVer, IconeOcultar, IconeAviso } from './Icones';
import { useAuth } from '../context/AuthContext';

/**
 * Formulário de login partilhado.
 *  - interno = false: estudante (número de estudante + senha) → /auth/login
 *  - interno = true:  tesouraria/admin (e-mail + senha)       → /auth/login-interno
 * Trata as 3 tentativas e o bloqueio da conta.
 */
function FormLogin({ interno = false, identificadorInicial = '' }) {
  const [identificador, setIdentificador] = useState(identificadorInicial);
  const [senha, setSenha] = useState('');
  const [verSenha, setVerSenha] = useState(false);
  const [loading, setLoading] = useState(false);
  // { tipo: 'senha' | 'bloqueada' | 'geral', mensagem, restantes }
  const [erro, setErro] = useState(null);
  const { login } = useAuth();
  const navigate = useNavigate();

  const linkRecuperar = `/recuperar-senha${identificador.trim() ? `?conta=${encodeURIComponent(identificador.trim())}` : ''}`;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErro(null);

    try {
      await login(identificador.trim(), senha, { interno });
      toast.success('Sessão iniciada com sucesso!');
      navigate('/');
    } catch (error) {
      const dados = error.response?.data || {};
      if (dados.codigo === 'CONTA_BLOQUEADA') {
        setErro({ tipo: 'bloqueada', mensagem: dados.message });
      } else if (dados.codigo === 'CONTA_POR_ACTIVAR') {
        setErro({ tipo: 'por-activar', mensagem: dados.message });
        setSenha('');
      } else if (dados.codigo === 'SENHA_INCORRECTA') {
        setErro({ tipo: 'senha', mensagem: dados.message, restantes: dados.tentativas_restantes });
        setSenha('');
      } else {
        setErro({ tipo: 'geral', mensagem: dados.message || 'Erro ao iniciar sessão' });
      }
    } finally {
      setLoading(false);
    }
  };

  const Icone = interno ? IconeEmail : IconeUtilizador;

  return (
    <>
      {/* Conta bloqueada */}
      {erro?.tipo === 'bloqueada' && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
          <p className="flex items-center gap-2 font-semibold">
            <IconeCadeado /> Conta bloqueada
          </p>
          <p className="mt-1">{erro.mensagem}</p>
          <Link to={linkRecuperar} className="btn-primary mt-3 text-sm py-2">
            Recuperar senha
          </Link>
        </div>
      )}

      {/* Conta criada pela secretaria e ainda não activada */}
      {erro?.tipo === 'por-activar' && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="alert">
          <p className="flex items-center gap-2 font-semibold">
            <IconeEmail /> Conta por activar
          </p>
          <p className="mt-1">{erro.mensagem}</p>
          <Link to={linkRecuperar} className="btn-primary mt-3 text-sm py-2">
            Receber novo link de activação
          </Link>
        </div>
      )}

      <form onSubmit={handleSubmit} className="card space-y-5">
        {erro?.tipo === 'senha' && (
          <div
            className={`flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm ${
              erro.restantes === 1 ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-800'
            }`}
            role="alert"
          >
            <IconeAviso className="mt-0.5 shrink-0" />
            <span>{erro.mensagem}</span>
          </div>
        )}
        {erro?.tipo === 'geral' && (
          <div className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-800" role="alert">
            <IconeAviso className="mt-0.5 shrink-0" />
            <span>{erro.mensagem}</span>
          </div>
        )}

        <div>
          <label htmlFor="identificador" className="block mb-1.5 text-sm font-medium text-gray-700">
            {interno ? 'E-mail' : 'Número de estudante'}
          </label>
          <div className="relative">
            <Icone className="absolute text-gray-400 -translate-y-1/2 left-3.5 top-1/2" />
            <input
              id="identificador"
              type={interno ? 'email' : 'text'}
              autoComplete="username"
              autoCapitalize={interno ? 'none' : 'characters'}
              spellCheck={false}
              value={identificador}
              onChange={(e) => {
                setIdentificador(e.target.value);
                if (erro) setErro(null); // outra conta: limpar o aviso anterior
              }}
              className="input-field pl-10"
              placeholder={interno ? 'nome@ISPEKA.ao' : 'Ex.: 245480'}
              required
            />
          </div>
          {!interno && (
            <p className="mt-1.5 text-xs text-gray-500">É o seu número de matrícula, que está no cartão de estudante.</p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="senha" className="text-sm font-medium text-gray-700">
              Senha
            </label>
            <Link to={linkRecuperar} className="text-sm font-medium text-primary-700 hover:underline">
              Esqueceu a senha?
            </Link>
          </div>
          <div className="relative">
            <IconeCadeado className="absolute text-gray-400 -translate-y-1/2 left-3.5 top-1/2" />
            <input
              id="senha"
              type={verSenha ? 'text' : 'password'}
              autoComplete="current-password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              className={`input-field pl-10 pr-11 ${erro?.tipo === 'senha' ? 'border-amber-400' : ''}`}
              placeholder="••••••••"
              required
              disabled={erro?.tipo === 'bloqueada'}
            />
            <button
              type="button"
              onClick={() => setVerSenha((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-gray-400 hover:text-gray-600"
              aria-label={verSenha ? 'Esconder senha' : 'Mostrar senha'}
            >
              {verSenha ? <IconeOcultar /> : <IconeVer />}
            </button>
          </div>
        </div>

        <button type="submit" disabled={loading || erro?.tipo === 'bloqueada'} className="btn-primary w-full py-3">
          {loading ? (
            <div className="w-5 h-5 border-b-2 border-white rounded-full animate-spin"></div>
          ) : (
            <>
              <IconeEntrar />
              Entrar
            </>
          )}
        </button>
      </form>
    </>
  );
}

export default FormLogin;
