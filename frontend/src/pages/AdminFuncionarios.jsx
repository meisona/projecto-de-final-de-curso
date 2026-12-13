import { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import api from '../services/api';
import { formatDateTime } from '../utils/formato';
import Indicador from '../components/Indicador';
import LinksActivacao from '../components/LinksActivacao';
import {
  IconeUtilizadores, IconeSucesso, IconeRelogio, IconeAdicionar, IconeFechar, IconeEnviar, IconeVisto, IconeEmail,
  IconeCadeado, IconePesquisar, IconeDesbloquear, IconeAviso
} from '../components/Icones';

const campoCls =
  'w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm focus:ring-2 focus:ring-primary-500 outline-none';
const VAZIO = { nome: '', email: '' };

const ESTADOS = {
  activa: { texto: 'Activa', Icone: IconeVisto, cls: 'bg-primary-50 text-primary-700 ring-primary-200' },
  por_activar: { texto: 'Por activar', Icone: IconeEmail, cls: 'bg-accent-50 text-accent-700 ring-accent-200' },
  bloqueada: { texto: 'Bloqueada (senha)', Icone: IconeCadeado, cls: 'bg-red-50 text-red-700 ring-red-200' },
  desactivada: { texto: 'Acesso desactivado', Icone: IconeCadeado, cls: 'bg-gray-100 text-gray-600 ring-gray-300' }
};

/**
 * Administração: funcionários da tesouraria.
 * O administrador regista-os; cada um activa a conta pelo e-mail e entra com e-mail e senha.
 * Quando alguém deixa a tesouraria, o acesso é desactivado (o histórico fica guardado).
 */
function AdminFuncionarios() {
  const [aberto, setAberto] = useState(false);
  const [form, setForm] = useState(VAZIO);
  const [erros, setErros] = useState({});
  const [aGuardar, setAGuardar] = useState(false);
  const [links, setLinks] = useState([]);

  const [q, setQ] = useState('');
  const [estado, setEstado] = useState('');
  const [lista, setLista] = useState({ dados: [], resumo: { total: 0, activas: 0, por_activar: 0, desactivadas: 0 } });
  const [loading, setLoading] = useState(true);
  const [aTratar, setATratar] = useState(null);
  const [aConfirmar, setAConfirmar] = useState(null);

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      if (q.trim()) p.set('q', q.trim());
      if (estado) p.set('estado', estado);
      const { data } = await api.get(`/admin/funcionarios?${p}`);
      setLista(data);
    } catch {
      toast.error('Erro ao carregar os funcionários');
    } finally {
      setLoading(false);
    }
  }, [q, estado]);

  useEffect(() => {
    const t = setTimeout(carregar, 250);
    return () => clearTimeout(t);
  }, [carregar]);

  const alterar = (e) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    if (erros[e.target.name]) setErros((x) => ({ ...x, [e.target.name]: undefined }));
  };

  const registar = async (e) => {
    e.preventDefault();
    setAGuardar(true);
    try {
      const { data } = await api.post('/admin/funcionarios', form);
      toast.success(
        data.email_enviado
          ? `${data.funcionario.nome} registado. E-mail de activação enviado para ${data.funcionario.email}.`
          : `${data.funcionario.nome} registado.`,
        { autoClose: 6000 }
      );
      if (data.erro_email) toast.warning(data.erro_email, { autoClose: 8000 });
      if (data.link_activacao) setLinks((l) => [{ nome: data.funcionario.nome, link: data.link_activacao }, ...l]);
      setForm(VAZIO);
      setErros({});
      carregar();
    } catch (error) {
      setErros(error.response?.data?.erros || {});
      toast.error(error.response?.data?.message || 'Erro ao registar o funcionário');
    } finally {
      setAGuardar(false);
    }
  };

  const reenviar = async (f) => {
    setATratar(f.id);
    try {
      const { data } = await api.post(`/admin/funcionarios/${f.id}/reenviar-activacao`);
      if (data.link_activacao) {
        setLinks((l) => [{ nome: f.nome, link: data.link_activacao }, ...l]);
        toast.info('Novo link de activação gerado (o anterior deixou de funcionar)');
      } else if (data.email_enviado) {
        toast.success(`E-mail de activação reenviado para ${f.email}`);
      } else {
        toast.warning(data.erro_email || 'Não foi possível enviar o e-mail');
      }
      carregar();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Erro ao reenviar');
    } finally {
      setATratar(null);
    }
  };

  const alterarAcesso = async (f, activar) => {
    if (!activar && aConfirmar !== f.id) {
      setAConfirmar(f.id);
      return;
    }
    setATratar(f.id);
    try {
      await api.patch(`/admin/funcionarios/${f.id}/acesso`, { ativo: activar });
      toast.success(activar ? `Acesso de ${f.nome} reactivado` : `Acesso de ${f.nome} desactivado. A sessão dele terminou.`);
      setAConfirmar(null);
      carregar();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Erro ao alterar o acesso');
    } finally {
      setATratar(null);
    }
  };

  const erro = (campo) => (erros[campo] ? <p className="mt-1 text-xs text-red-600">{erros[campo]}</p> : null);
  const cls = (campo) => `${campoCls} ${erros[campo] ? 'border-red-400' : ''}`;
  const { resumo } = lista;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h1 className="page-title">Funcionários da Tesouraria</h1>
          <p className="page-subtitle">
            Registe quem trabalha na tesouraria. Cada funcionário activa a conta pelo e-mail e entra com o e-mail e a sua senha.
          </p>
        </div>
        <button type="button" onClick={() => setAberto((v) => !v)} className="btn-primary text-sm" aria-expanded={aberto}>
          <IconeAdicionar /> Novo funcionário
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <Indicador icone={IconeUtilizadores} tom="verde" titulo="Activos" valor={resumo.activas} detalhe="Com acesso à tesouraria" />
        <Indicador icone={IconeRelogio} tom="laranja" titulo="Por activar" valor={resumo.por_activar} detalhe="À espera do e-mail" />
        <Indicador icone={IconeCadeado} tom="cinza" titulo="Desactivados" valor={resumo.desactivadas} detalhe="Sem acesso" />
      </div>

      <LinksActivacao links={links} onFechar={() => setLinks([])} />

      {aberto && (
        <form onSubmit={registar} className="card space-y-4" noValidate>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Registar funcionário</h2>
              <p className="text-sm text-gray-500">Recebe por e-mail o link para escolher a senha e o endereço da entrada interna.</p>
            </div>
            <button type="button" onClick={() => setAberto(false)} className="text-gray-400 hover:text-gray-600" aria-label="Fechar">
              <IconeFechar />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="f-nome" className="block text-xs font-medium text-gray-600 mb-1">Nome completo</label>
              <input id="f-nome" name="nome" value={form.nome} onChange={alterar} className={cls('nome')} placeholder="Nome do funcionário" />
              {erro('nome')}
            </div>
            <div>
              <label htmlFor="f-email" className="block text-xs font-medium text-gray-600 mb-1">E-mail de trabalho</label>
              <input id="f-email" name="email" type="email" value={form.email} onChange={alterar} className={cls('email')} placeholder="nome@ispeka.ao" />
              {erro('email') || <p className="mt-1 text-xs text-gray-400">É com este e-mail que vai entrar</p>}
            </div>
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="flex items-center gap-2 text-xs text-gray-500">
              <IconeCadeado /> A senha é escolhida pelo funcionário — o administrador nunca a conhece.
            </p>
            <button type="submit" disabled={aGuardar} className="btn-primary text-sm disabled:opacity-60">
              {aGuardar ? <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" /> : <IconeEnviar />}
              Registar e enviar activação
            </button>
          </div>
        </form>
      )}

      <div className="card p-0 overflow-hidden">
        <div className="px-6 py-4 border-b grid grid-cols-1 md:grid-cols-[1fr_14rem] gap-3">
          <div className="relative">
            <IconePesquisar className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Pesquisar"
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
              placeholder="Nome ou e-mail" />
          </div>
          <select value={estado} onChange={(e) => setEstado(e.target.value)} className={campoCls} aria-label="Estado">
            <option value="">Todos</option>
            <option value="activa">Activos</option>
            <option value="por_activar">Por activar</option>
            <option value="desactivada">Desactivados</option>
          </select>
        </div>

        {lista.dados.length === 0 && !loading ? (
          <div className="text-center py-12 text-gray-500">
            <IconeUtilizadores className="mx-auto text-4xl mb-3 text-gray-300" />
            <p>{q || estado ? 'Nenhum funcionário encontrado.' : 'Ainda não há funcionários registados.'}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[46rem]">
              <thead className="bg-gray-50 border-b">
                <tr className="text-left text-gray-600">
                  <th className="py-3 px-4 font-semibold">Funcionário</th>
                  <th className="py-3 px-4 font-semibold">Conta</th>
                  <th className="py-3 px-4 font-semibold">Registado</th>
                  <th className="py-3 px-4"></th>
                </tr>
              </thead>
              <tbody className={loading ? 'opacity-60' : ''}>
                {lista.dados.map((f) => {
                  const e = ESTADOS[f.estado] || ESTADOS.activa;
                  return (
                    <tr key={f.id} className={`border-b hover:bg-gray-50 ${f.estado === 'desactivada' ? 'text-gray-400' : ''}`}>
                      <td className="py-3 px-4">
                        <span className={`block font-medium ${f.estado === 'desactivada' ? 'text-gray-500' : 'text-gray-800'}`}>{f.nome}</span>
                        <span className="text-xs text-gray-500">{f.email}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${e.cls}`}>
                          <e.Icone /> {e.texto}
                        </span>
                        {f.estado === 'por_activar' && (
                          <span className="block text-[11px] text-gray-500 mt-1">
                            {f.activacao_expira_em && new Date(f.activacao_expira_em) > new Date()
                              ? `Link válido até ${formatDateTime(f.activacao_expira_em)}`
                              : 'Link expirado'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-500 whitespace-nowrap">{f.criado_em ? formatDateTime(f.criado_em) : '—'}</td>
                      <td className="py-3 px-4">
                        <div className="flex justify-end gap-1 whitespace-nowrap">
                          {f.estado === 'por_activar' && (
                            <button type="button" onClick={() => reenviar(f)} disabled={aTratar === f.id}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-primary-700 hover:bg-primary-50 disabled:opacity-50">
                              <IconeEnviar /> Reenviar activação
                            </button>
                          )}
                          {f.estado === 'desactivada' ? (
                            <button type="button" onClick={() => alterarAcesso(f, true)} disabled={aTratar === f.id}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-primary-700 hover:bg-primary-50 disabled:opacity-50">
                              <IconeDesbloquear /> Reactivar acesso
                            </button>
                          ) : (
                            <button type="button" onClick={() => alterarAcesso(f, false)} disabled={aTratar === f.id}
                              onBlur={() => aConfirmar === f.id && setAConfirmar(null)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${
                                aConfirmar === f.id ? 'bg-red-600 text-white hover:bg-red-700' : 'text-red-600 hover:bg-red-50'
                              }`}>
                              {aConfirmar === f.id ? <><IconeAviso /> Confirmar: desactivar</> : <><IconeCadeado /> Desactivar acesso</>}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-gray-500 flex items-start gap-2">
        <IconeSucesso className="mt-0.5 text-gray-400" />
        Desactivar não apaga nada: os movimentos e recibos feitos por esse funcionário continuam guardados. A sessão dele termina de imediato.
      </p>
    </div>
  );
}

export default AdminFuncionarios;
