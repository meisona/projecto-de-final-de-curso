import { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import {
  IconeUtilizador, IconeEmail, IconeTelefone, IconeLocal, IconeCartao, IconeCurso, IconeCalendario, IconeEditar,
  IconeManha, IconeTarde, IconeNoite, IconeCadeado, IconeVer, IconeOcultar, IconeVisto, IconeFechar, IconeAviso, IconeSeguranca
} from '../components/Icones';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { PERIODOS } from '../utils/formato';
import RequisitosSenha, { requisitosSenha } from '../components/RequisitosSenha';

const ICONE_PERIODO = { manha: IconeManha, tarde: IconeTarde, noite: IconeNoite };
const HORARIO_PERIODO = { manha: 'Aulas de manhã', tarde: 'Aulas à tarde', noite: 'Aulas à noite' };

const iniciais = (nome = '') =>
  nome.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

function Campo({ label, erro, children, htmlFor }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-gray-700 mb-1.5">
        {label}
      </label>
      {children}
      {erro && <p className="mt-1 text-xs text-red-600">{erro}</p>}
    </div>
  );
}

function Info({ icone: Icone, label, valor, destaque }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-sand-100 text-gray-600 shrink-0">
        <Icone />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-gray-500">{label}</p>
        <p className={`font-medium break-words ${destaque ? 'text-primary-700' : 'text-gray-900'}`}>
          {valor || <span className="text-gray-400 font-normal">Não indicado</span>}
        </p>
      </div>
    </div>
  );
}

// Escolha do período: três botões grandes (fáceis de tocar no telemóvel)
function EscolhaPeriodo({ valor, onChange }) {
  return (
    <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Período">
      {Object.entries(PERIODOS).map(([id, nome]) => {
        const Icone = ICONE_PERIODO[id];
        const activo = valor === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={activo}
            onClick={() => onChange(id)}
            className={`flex flex-col items-center gap-1 rounded-lg border-2 px-2 py-3 text-sm font-semibold transition-colors ${
              activo
                ? 'border-primary-600 bg-primary-50 text-primary-800'
                : 'border-gray-200 text-gray-600 hover:border-primary-300'
            }`}
          >
            <Icone className="text-lg" />
            {nome}
          </button>
        );
      })}
    </div>
  );
}

function Perfil() {
  const { updateUser } = useAuth();
  const [aluno, setAluno] = useState(null);
  const [loading, setLoading] = useState(true);

  // Edição dos dados pessoais
  const [editar, setEditar] = useState(false);
  const [form, setForm] = useState({});
  const [errosForm, setErrosForm] = useState({});
  const [aGuardar, setAGuardar] = useState(false);

  // Alteração da senha
  const [senha, setSenha] = useState({ senha_atual: '', nova_senha: '', confirmar: '' });
  const [verSenhas, setVerSenhas] = useState(false);
  const [errosSenha, setErrosSenha] = useState({});
  const [aAlterarSenha, setAAlterarSenha] = useState(false);

  useEffect(() => {
    api
      .get('/alunos/perfil')
      .then((res) => setAluno(res.data))
      .catch(() => setAluno(null))
      .finally(() => setLoading(false));
  }, []);

  const abrirEdicao = () => {
    setForm({
      nome: aluno.nome || '',
      email: aluno.email || '',
      telefone: aluno.telefone || '',
      endereco: aluno.endereco || '',
      periodo: aluno.periodo || ''
    });
    setErrosForm({});
    setEditar(true);
  };

  const campoForm = (nome) => ({
    id: nome,
    value: form[nome] ?? '',
    onChange: (e) => setForm((f) => ({ ...f, [nome]: e.target.value }))
  });

  const guardarDados = async (e) => {
    e.preventDefault();
    if (!form.periodo) {
      setErrosForm({ periodo: 'Escolha o período: manhã, tarde ou noite' });
      return;
    }
    setAGuardar(true);
    setErrosForm({});
    try {
      const emailMudou = form.email.trim().toLowerCase() !== (aluno.email || '').toLowerCase();
      const res = await api.put('/alunos/perfil', form);
      setAluno(res.data.aluno);
      updateUser({ nome: res.data.aluno.nome, email: res.data.aluno.email });
      setEditar(false);
      toast.success(emailMudou ? 'Dados actualizados. Use o novo e-mail para entrar.' : 'Dados actualizados com sucesso');
    } catch (error) {
      setErrosForm(error.response?.data?.erros || {});
      toast.error(error.response?.data?.message || 'Erro ao guardar os dados');
    } finally {
      setAGuardar(false);
    }
  };

  const alterarSenha = async (e) => {
    e.preventDefault();
    if (!requisitosSenha(senha.nova_senha, senha.confirmar).every((r) => r.ok)) {
      setErrosSenha({ nova_senha: 'A nova senha não cumpre os requisitos' });
      return;
    }
    setAAlterarSenha(true);
    setErrosSenha({});
    try {
      await api.put('/auth/senha', { senha_atual: senha.senha_atual, nova_senha: senha.nova_senha });
      setSenha({ senha_atual: '', nova_senha: '', confirmar: '' });
      toast.success('Senha alterada com sucesso');
    } catch (error) {
      setErrosSenha(error.response?.data?.erros || {});
      toast.error(error.response?.data?.message || 'Erro ao alterar a senha');
    } finally {
      setAAlterarSenha(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (!aluno) {
    return (
      <div className="card text-center py-12">
        <p className="text-gray-500">Erro ao carregar dados do perfil.</p>
      </div>
    );
  }

  const IconePeriodo = ICONE_PERIODO[aluno.periodo];
  const requisitos = requisitosSenha(senha.nova_senha, senha.confirmar);
  const tipoSenha = verSenhas ? 'text' : 'password';

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="page-title">Meu Perfil</h1>
        <p className="page-subtitle">Os seus dados pessoais, académicos e a segurança da conta.</p>
      </div>

      {/* Resumo */}
      <div className="card flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
        <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary-600 to-primary-800 text-white flex items-center justify-center text-2xl font-bold shrink-0 mx-auto sm:mx-0">
          {iniciais(aluno.nome)}
        </div>
        <div className="flex-1 min-w-0 text-center sm:text-left">
          <h2 className="text-xl sm:text-2xl font-bold text-gray-900 break-words">{aluno.nome}</h2>
          <p className="text-sm text-gray-500">{aluno.email}</p>
          <div className="mt-2 flex flex-wrap justify-center sm:justify-start gap-2">
            <span className="badge-success">{aluno.numero_matricula}</span>
            <span className="badge-neutral">{aluno.curso_nome || 'Sem curso'}</span>
            {aluno.periodo ? (
              <span className="badge bg-accent-50 text-accent-700 ring-1 ring-inset ring-accent-200">
                <IconePeriodo /> {PERIODOS[aluno.periodo]}
              </span>
            ) : (
              <span className="badge-warning">Período por definir</span>
            )}
          </div>
        </div>
        {!editar && (
          <button onClick={abrirEdicao} className="btn-outline self-center sm:self-auto">
            <IconeEditar /> Editar dados
          </button>
        )}
      </div>

      {!aluno.periodo && !editar && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <IconeAviso className="shrink-0 hidden sm:block" />
          <span className="flex-1">
            <strong>Falta indicar o seu período de estudo.</strong> Diga-nos se estuda de manhã, à tarde ou à noite.
          </span>
          <button onClick={abrirEdicao} className="btn-primary text-sm py-1.5">
            Indicar agora
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Dados pessoais */}
        <div className="card lg:col-span-2">
          <div className="flex items-center justify-between gap-2 mb-5">
            <h3 className="section-title">Dados pessoais</h3>
            {!editar && (
              <button onClick={abrirEdicao} className="text-sm font-semibold text-primary-700 hover:underline flex items-center gap-1">
                <IconeEditar /> Editar
              </button>
            )}
          </div>

          {!editar ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <Info icone={IconeUtilizador} label="Nome completo" valor={aluno.nome} />
              <Info icone={IconeEmail} label="E-mail" valor={aluno.email} />
              <Info icone={IconeTelefone} label="Telefone" valor={aluno.telefone} />
              <Info
                icone={IconePeriodo || IconeCalendario}
                label="Período"
                valor={aluno.periodo ? `${PERIODOS[aluno.periodo]} · ${HORARIO_PERIODO[aluno.periodo]}` : null}
              />
              <div className="sm:col-span-2">
                <Info icone={IconeLocal} label="Endereço" valor={aluno.endereco} />
              </div>
            </div>
          ) : (
            <form onSubmit={guardarDados} className="space-y-4" noValidate>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <Campo label="Nome completo" htmlFor="nome" erro={errosForm.nome}>
                    <input {...campoForm('nome')} className="input-field" autoComplete="name" required />
                  </Campo>
                </div>
                <Campo label="E-mail" htmlFor="email" erro={errosForm.email}>
                  <input {...campoForm('email')} type="email" className="input-field" autoComplete="email" required />
                </Campo>
                <Campo label="Telefone" htmlFor="telefone" erro={errosForm.telefone}>
                  <input
                    {...campoForm('telefone')}
                    type="tel"
                    inputMode="tel"
                    className="input-field"
                    placeholder="923 456 789"
                    autoComplete="tel"
                  />
                </Campo>
                <div className="sm:col-span-2">
                  <Campo label="Endereço" htmlFor="endereco" erro={errosForm.endereco}>
                    <input
                      {...campoForm('endereco')}
                      className="input-field"
                      placeholder="Bairro, rua, município"
                      autoComplete="street-address"
                    />
                  </Campo>
                </div>
                <div className="sm:col-span-2">
                  <Campo label="Período de estudo" erro={errosForm.periodo}>
                    <EscolhaPeriodo valor={form.periodo} onChange={(p) => setForm((f) => ({ ...f, periodo: p }))} />
                  </Campo>
                </div>
              </div>

              {form.email && form.email.trim().toLowerCase() !== (aluno.email || '').toLowerCase() && (
                <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
                  Ao mudar o e-mail, passa a entrar no sistema com o novo endereço.
                </p>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditar(false)} className="btn-outline">
                  <IconeFechar /> Cancelar
                </button>
                <button type="submit" disabled={aGuardar} className="btn-primary">
                  {aGuardar ? (
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  ) : (
                    <IconeVisto />
                  )}
                  Guardar alterações
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Dados académicos */}
        <div className="card">
          <h3 className="section-title mb-5">Dados académicos</h3>
          <div className="space-y-4">
            <Info icone={IconeCartao} label="Número de matrícula" valor={aluno.numero_matricula} destaque />
            <Info icone={IconeCurso} label="Curso" valor={aluno.curso_nome} />
            <Info icone={IconeSeguranca} label="Bilhete de identidade" valor={aluno.bi} />
            <div className="grid grid-cols-2 gap-4">
              <Info icone={IconeCalendario} label="Ingresso" valor={aluno.ano_ingresso} />
              <Info icone={IconeCalendario} label="Ano actual" valor={aluno.ano_atual ? `${aluno.ano_atual}º ano` : null} />
            </div>
          </div>
          <p className="mt-5 text-xs text-gray-500 border-t pt-3">
            Para corrigir estes dados, dirija-se à secretaria académica.
          </p>
        </div>

        {/* Segurança */}
        <div className="card lg:col-span-2">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h3 className="section-title flex items-center gap-2">
              <IconeCadeado className="text-primary-600" /> Alterar senha
            </h3>
            <button
              type="button"
              onClick={() => setVerSenhas((v) => !v)}
              className="text-xs font-medium text-gray-500 hover:text-gray-700 flex items-center gap-1"
            >
              {verSenhas ? <IconeOcultar /> : <IconeVer />} {verSenhas ? 'Esconder' : 'Mostrar'}
            </button>
          </div>
          <p className="text-sm text-gray-500 mb-5">Por segurança, confirme a sua senha actual.</p>

          <form onSubmit={alterarSenha} className="space-y-4" noValidate>
            <Campo label="Senha actual" htmlFor="senha_atual" erro={errosSenha.senha_atual}>
              <input
                id="senha_atual"
                type={tipoSenha}
                value={senha.senha_atual}
                onChange={(e) => setSenha((s) => ({ ...s, senha_atual: e.target.value }))}
                className="input-field"
                autoComplete="current-password"
                required
              />
            </Campo>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Campo label="Nova senha" htmlFor="nova_senha" erro={errosSenha.nova_senha}>
                <input
                  id="nova_senha"
                  type={tipoSenha}
                  value={senha.nova_senha}
                  onChange={(e) => setSenha((s) => ({ ...s, nova_senha: e.target.value }))}
                  className="input-field"
                  autoComplete="new-password"
                  required
                />
              </Campo>
              <Campo label="Confirmar nova senha" htmlFor="confirmar">
                <input
                  id="confirmar"
                  type={tipoSenha}
                  value={senha.confirmar}
                  onChange={(e) => setSenha((s) => ({ ...s, confirmar: e.target.value }))}
                  className="input-field"
                  autoComplete="new-password"
                  required
                />
              </Campo>
            </div>

            <RequisitosSenha senha={senha.nova_senha} confirmar={senha.confirmar} />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={aAlterarSenha || !senha.senha_atual || !requisitos.every((r) => r.ok)}
                className="btn-primary w-full sm:w-auto"
              >
                {aAlterarSenha ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                ) : (
                  <IconeCadeado />
                )}
                Alterar senha
              </button>
            </div>
          </form>
        </div>

        {/* Cartão de estudante */}
        <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-primary-700 to-primary-950 p-6 text-white shadow-card self-start">
          <div className="absolute -right-12 -bottom-12 w-44 h-44 rounded-full bg-white/5" aria-hidden="true" />
          <div className="relative flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] tracking-wider text-primary-200">CARTÃO DE ESTUDANTE</p>
              <p className="text-sm font-semibold mt-1 leading-snug">Instituto Superior Politécnico Kalandula</p>
            </div>
            <div className="bg-white rounded-lg p-1 shrink-0">
              <img src="/logo-ispeka.png" alt="" className="w-10 h-10 object-contain" />
            </div>
          </div>
          <div className="relative mt-6 h-1 w-12 rounded-full bg-accent-500" />
          <p className="relative mt-3 text-lg font-bold leading-tight break-words">{aluno.nome}</p>
          <div className="relative mt-4 grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-[11px] text-primary-200">MATRÍCULA</p>
              <p className="font-semibold">{aluno.numero_matricula}</p>
            </div>
            <div>
              <p className="text-[11px] text-primary-200">PERÍODO</p>
              <p className="font-semibold">{PERIODOS[aluno.periodo] || '—'}</p>
            </div>
            <div className="col-span-2">
              <p className="text-[11px] text-primary-200">CURSO</p>
              <p className="font-semibold">{aluno.curso_nome || '—'}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Perfil;
