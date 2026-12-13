import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { IconeUtilizador, IconeVoltar, IconeEnviar, IconeSucesso, IconeInfo } from '../components/Icones';
import api from '../services/api';
import { rotaLogin } from '../services/sessao';
import AuthShell from '../components/AuthShell';

const ESPERA_REENVIO = 60; // segundos

function RecuperarSenha() {
  const [searchParams] = useSearchParams();
  // E-mail ou número de estudante
  const [conta, setConta] = useState(searchParams.get('conta') || searchParams.get('email') || '');
  const [aEnviar, setAEnviar] = useState(false);
  const [enviado, setEnviado] = useState(null); // resposta do servidor
  const [erro, setErro] = useState('');
  const [espera, setEspera] = useState(0);

  // Contagem decrescente para poder reenviar
  useEffect(() => {
    if (espera <= 0) return undefined;
    const t = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  const enviar = async (e) => {
    e?.preventDefault();
    setErro('');
    setAEnviar(true);
    try {
      const res = await api.post('/auth/recuperar-senha', { identificador: conta.trim() });
      setEnviado(res.data);
      setEspera(ESPERA_REENVIO);
    } catch (error) {
      setErro(error.response?.data?.message || 'Não foi possível enviar o pedido. Tente novamente.');
    } finally {
      setAEnviar(false);
    }
  };

  if (enviado) {
    return (
      <AuthShell titulo="Verifique o seu e-mail">
        <div className="card space-y-4">
          <div className="flex items-start gap-3">
            <span className="flex items-center justify-center w-10 h-10 rounded-full bg-primary-50 text-primary-700 shrink-0">
              <IconeSucesso size={20} />
            </span>
            <div className="text-sm text-gray-700">
              <p>{enviado.message}</p>
              <p className="mt-2">
                {conta.includes('@') ? (
                  <>
                    Enviámos para <strong className="break-all">{conta}</strong>.
                  </>
                ) : (
                  <>
                    Enviámos para o e-mail associado ao nº de estudante <strong>{conta.toUpperCase()}</strong>.
                  </>
                )}{' '}
                O link é válido durante{' '}
                <strong>30 minutos</strong> e só pode ser usado uma vez.
              </p>
            </div>
          </div>

          {enviado.modo_desenvolvimento && (
            <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
              <IconeInfo className="mt-0.5 shrink-0" />
              <span>
                Modo de desenvolvimento: o envio de e-mails não está configurado, por isso o link foi mostrado na
                consola do backend.
              </span>
            </div>
          )}

          <p className="text-xs text-gray-500">Não recebeu? Veja a pasta de spam ou peça um novo link.</p>

          <div className="flex flex-col sm:flex-row gap-2">
            <button onClick={enviar} disabled={espera > 0 || aEnviar} className="btn-outline flex-1">
              <IconeEnviar /> {espera > 0 ? `Reenviar (${espera}s)` : 'Reenviar link'}
            </button>
            <Link to={rotaLogin()} className="btn-primary flex-1">
              Voltar ao login
            </Link>
          </div>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      titulo="Recuperar senha"
      subtitulo="Indique o e-mail ou o número de estudante. Enviamos um link para o e-mail da sua conta."
    >
      <form onSubmit={enviar} className="card space-y-5">
        {erro && (
          <p className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-800" role="alert">
            {erro}
          </p>
        )}
        <div>
          <label htmlFor="conta" className="block mb-1.5 text-sm font-medium text-gray-700">
            E-mail ou nº de estudante
          </label>
          <div className="relative">
            <IconeUtilizador className="absolute text-gray-400 -translate-y-1/2 left-3.5 top-1/2" />
            <input
              id="conta"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={conta}
              onChange={(e) => setConta(e.target.value)}
              className="input-field pl-10"
              placeholder="245480 ou email@aluno.ispeka.ao"
              required
              autoFocus
            />
          </div>
        </div>

        <button type="submit" disabled={aEnviar || !conta.trim()} className="btn-primary w-full py-3">
          {aEnviar ? (
            <div className="w-5 h-5 border-b-2 border-white rounded-full animate-spin"></div>
          ) : (
            <>
              <IconeEnviar /> Enviar link de recuperação
            </>
          )}
        </button>

        <p className="text-xs text-gray-500">
          Ao definir a nova senha, a sua conta fica desbloqueada automaticamente.
        </p>
      </form>

      <Link to={rotaLogin()} className="mt-6 flex items-center justify-center gap-1 text-sm font-semibold text-primary-700 hover:underline">
        <IconeVoltar /> Voltar ao login
      </Link>
    </AuthShell>
  );
}

export default RecuperarSenha;
