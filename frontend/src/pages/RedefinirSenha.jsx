import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { IconeCadeado, IconeVer, IconeOcultar, IconeSucesso, IconeAviso } from '../components/Icones';
import { toast } from 'react-toastify';
import api from '../services/api';
import { rotaLogin } from '../services/sessao';
import AuthShell from '../components/AuthShell';
import RequisitosSenha, { senhaValida } from '../components/RequisitosSenha';

function RedefinirSenha() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const navigate = useNavigate();
  // O mesmo ecrã serve para "Redefinir senha" e para "Activar conta" (conta criada pelo admin)
  const viaActivacao = useLocation().pathname === '/activar-conta';

  const [estado, setEstado] = useState('a-verificar'); // a-verificar | invalido | valido | concluido
  const [emailMascarado, setEmailMascarado] = useState('');
  const [tipo, setTipo] = useState(viaActivacao ? 'activacao' : 'redefinicao');
  const [aluno, setAluno] = useState({ nome: '', numero: '' });
  const [perfil, setPerfil] = useState('aluno'); // 'aluno' | 'interno' (tesouraria)
  const variante = perfil === 'interno' ? 'interno' : 'estudante';
  const [numeroFinal, setNumeroFinal] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [nova, setNova] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [verSenhas, setVerSenhas] = useState(false);
  const [aGuardar, setAGuardar] = useState(false);

  // Confirmar primeiro se o link ainda é válido
  useEffect(() => {
    if (!token) {
      setMensagem('O link está incompleto. Copie o endereço completo do e-mail.');
      setEstado('invalido');
      return;
    }
    api
      .get(`/auth/redefinir-senha/${encodeURIComponent(token)}`)
      .then((res) => {
        setEmailMascarado(res.data.email);
        setTipo(res.data.tipo || 'redefinicao');
        setAluno({ nome: res.data.nome || '', numero: res.data.numero || '' });
        setPerfil(res.data.perfil || 'aluno');
        setEstado('valido');
      })
      .catch((error) => {
        setMensagem(error.response?.data?.message || 'Este link expirou ou já foi usado.');
        setEstado('invalido');
      });
  }, [token]);

  const guardar = async (e) => {
    e.preventDefault();
    if (!senhaValida(nova, confirmar)) return;
    setAGuardar(true);
    try {
      const res = await api.post('/auth/redefinir-senha', { token, nova_senha: nova });
      setMensagem(res.data.message);
      setNumeroFinal(res.data.numero || '');
      setEstado('concluido');
    } catch (error) {
      const dados = error.response?.data || {};
      if (dados.codigo === 'LINK_INVALIDO') {
        setMensagem(dados.message);
        setEstado('invalido');
      } else {
        toast.error(dados.message || 'Erro ao guardar a senha');
      }
    } finally {
      setAGuardar(false);
    }
  };

  const activacao = tipo === 'activacao';

  if (estado === 'a-verificar') {
    return (
      <AuthShell variante={variante} titulo={activacao ? 'Activar conta' : 'Redefinir senha'}>
        <div className="card flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600"></div>
        </div>
      </AuthShell>
    );
  }

  if (estado === 'invalido') {
    return (
      <AuthShell variante={variante} titulo="Link inválido">
        <div className="card space-y-4">
          <div className="flex items-start gap-3 text-sm text-gray-700">
            <span className="flex items-center justify-center w-10 h-10 rounded-full bg-red-50 text-red-600 shrink-0">
              <IconeAviso size={20} />
            </span>
            <p className="pt-2">{mensagem}</p>
          </div>
          <Link to="/recuperar-senha" className="btn-primary w-full">
            Pedir novo link
          </Link>
          {viaActivacao && (
            <p className="text-xs text-gray-500">
              Indique o seu número de estudante: se a conta ainda não estiver activada, recebe um novo link de activação.
            </p>
          )}
        </div>
      </AuthShell>
    );
  }

  if (estado === 'concluido') {
    return (
      <AuthShell variante={variante} titulo={activacao ? 'Conta activada' : 'Senha redefinida'}>
        <div className="card space-y-4">
          <div className="flex items-start gap-3 text-sm text-gray-700">
            <span className="flex items-center justify-center w-10 h-10 rounded-full bg-primary-50 text-primary-700 shrink-0">
              <IconeSucesso size={20} />
            </span>
            <p className="pt-2">{mensagem}</p>
          </div>
          {activacao && numeroFinal && (
            <p className="rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-800">
              O seu número de estudante: <strong className="font-mono tracking-wider">{numeroFinal}</strong>
            </p>
          )}
          <button
            onClick={() => {
              if (activacao && perfil === 'interno') navigate('/acesso-interno');
              else if (activacao) navigate('/login', { state: { matricula: numeroFinal } });
              else navigate(rotaLogin());
            }}
            className="btn-primary w-full py-3"
          >
            Entrar
          </button>
        </div>
      </AuthShell>
    );
  }

  const tipoCampo = verSenhas ? 'text' : 'password';

  return (
    <AuthShell variante={variante}
      titulo={activacao ? `Bem-vindo(a)${aluno.nome ? `, ${aluno.nome}` : ''}!` : 'Definir nova senha'}
      subtitulo={
        activacao
          ? perfil === 'interno'
            ? 'Escolha a senha da sua conta da Tesouraria.'
            : 'Escolha a senha da sua conta no Portal do Estudante.'
          : `Conta: ${emailMascarado}`
      }
    >
      {activacao && aluno.numero && (
        <div className="mb-4 rounded-xl border border-primary-200 bg-primary-50 px-4 py-3 text-sm text-primary-900">
          <span className="block text-xs text-primary-700">Número de estudante</span>
          <span className="font-mono text-lg font-bold tracking-[0.2em]">{aluno.numero}</span>
          <span className="block text-xs text-primary-700 mt-1">É com este número que vai entrar no portal ({emailMascarado}).</span>
        </div>
      )}
      <form onSubmit={guardar} className="card space-y-5" noValidate>
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="nova" className="text-sm font-medium text-gray-700">
              {activacao ? 'Senha' : 'Nova senha'}
            </label>
            <button
              type="button"
              onClick={() => setVerSenhas((v) => !v)}
              className="text-xs font-medium text-gray-500 hover:text-gray-700 flex items-center gap-1"
            >
              {verSenhas ? <IconeOcultar /> : <IconeVer />} {verSenhas ? 'Esconder' : 'Mostrar'}
            </button>
          </div>
          <div className="relative">
            <IconeCadeado className="absolute text-gray-400 -translate-y-1/2 left-3.5 top-1/2" />
            <input
              id="nova"
              type={tipoCampo}
              autoComplete="new-password"
              value={nova}
              onChange={(e) => setNova(e.target.value)}
              className="input-field pl-10"
              autoFocus
              required
            />
          </div>
        </div>

        <div>
          <label htmlFor="confirmar" className="block mb-1.5 text-sm font-medium text-gray-700">
            {activacao ? 'Confirmar senha' : 'Confirmar nova senha'}
          </label>
          <div className="relative">
            <IconeCadeado className="absolute text-gray-400 -translate-y-1/2 left-3.5 top-1/2" />
            <input
              id="confirmar"
              type={tipoCampo}
              autoComplete="new-password"
              value={confirmar}
              onChange={(e) => setConfirmar(e.target.value)}
              className="input-field pl-10"
              required
            />
          </div>
        </div>

        <RequisitosSenha senha={nova} confirmar={confirmar} colunas={1} />

        <button type="submit" disabled={aGuardar || !senhaValida(nova, confirmar)} className="btn-primary w-full py-3">
          {aGuardar ? (
            <div className="w-5 h-5 border-b-2 border-white rounded-full animate-spin"></div>
          ) : (
            activacao ? 'Activar a minha conta' : 'Guardar nova senha'
          )}
        </button>
        <p className="text-xs text-gray-500">
          {activacao
            ? 'A senha é só sua: nem a secretaria nem a tesouraria a conhecem.'
            : 'Depois de guardar, a sua conta fica desbloqueada.'}
        </p>
      </form>
    </AuthShell>
  );
}

export default RedefinirSenha;
