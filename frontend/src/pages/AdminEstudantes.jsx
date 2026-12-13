import { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import api from '../services/api';
import { formatDateTime, PERIODOS } from '../utils/formato';
import Indicador from '../components/Indicador';
import Paginacao from '../components/Paginacao';
import LinksActivacao from '../components/LinksActivacao';
import {
  IconeUtilizadores, IconeSucesso, IconeRelogio, IconeAdicionar, IconeDescarregar, IconePesquisar, IconeFechar,
  IconeEnviar, IconeVisto, IconeEmail, IconeCadeado, IconeManha, IconeTarde, IconeNoite, IconeLista
} from '../components/Icones';

const ICONE_PERIODO = { manha: IconeManha, tarde: IconeTarde, noite: IconeNoite };
const POR_PAGINA = 20;
const campoCls =
  'w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm focus:ring-2 focus:ring-primary-500 outline-none';
const VAZIO = { nome: '', email: '', bi: '', telefone: '', curso_id: '', periodo: '' };
const MODELO_CSV =
  'nome;email;bi;telefone;curso;periodo\n' +
  'Ana Fernandes;ana.fernandes@aluno.ispeka.ao;004561237LA041;923111222;Engenharia Informatica;manha\n';

/**
 * Administração: registo dos estudantes. Só a instituição cria contas; o estudante
 * activa a sua conta pelo link enviado por e-mail e escolhe a própria senha.
 */
function AdminEstudantes() {
  const [cursos, setCursos] = useState([]);
  const [painel, setPainel] = useState(null); // 'novo' | 'importar' | null

  // Novo estudante
  const [form, setForm] = useState(VAZIO);
  const [erros, setErros] = useState({});
  const [aGuardar, setAGuardar] = useState(false);
  const [proximoNumero, setProximoNumero] = useState('');

  // Importação
  const [texto, setTexto] = useState('');
  const [resultadoImport, setResultadoImport] = useState(null);

  // Links para entregar (modo de demonstração)
  const [links, setLinks] = useState([]);

  // Lista
  const [q, setQ] = useState('');
  const [pesquisa, setPesquisa] = useState('');
  const [cursoFiltro, setCursoFiltro] = useState('');
  const [estado, setEstado] = useState('');
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(POR_PAGINA);
  const [lista, setLista] = useState({ dados: [], total: 0, resumo: { total: 0, activas: 0, por_activar: 0 } });
  const [loading, setLoading] = useState(true);
  const [aReenviar, setAReenviar] = useState(null);

  // Número que o sistema vai atribuir ao próximo estudante (só para mostrar)
  const actualizarProximo = useCallback(() => {
    api.get('/admin/estudantes/proximo-numero').then((r) => setProximoNumero(r.data.numero)).catch(() => {});
  }, []);
  useEffect(() => {
    if (painel === 'novo') actualizarProximo();
  }, [painel, actualizarProximo]);

  useEffect(() => {
    api.get('/cursos').then((r) => setCursos(r.data)).catch(() => setCursos([]));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setPesquisa(q.trim());
      setPagina(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ page: pagina, limit: porPagina });
      if (pesquisa) p.set('q', pesquisa);
      if (cursoFiltro) p.set('curso_id', cursoFiltro);
      if (estado) p.set('estado', estado);
      const { data } = await api.get(`/admin/estudantes?${p}`);
      setLista(data);
    } catch {
      toast.error('Erro ao carregar os estudantes');
    } finally {
      setLoading(false);
    }
  }, [pagina, porPagina, pesquisa, cursoFiltro, estado]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const alterar = (e) => {
    const { name } = e.target;
    const { value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    if (erros[name]) setErros((x) => ({ ...x, [name]: undefined }));
  };

  const registar = async (e) => {
    e.preventDefault();
    setAGuardar(true);
    try {
      const { data } = await api.post('/admin/estudantes', form);
      const propinas = data.propinas_criadas ? ` ${data.propinas_criadas} propina(s) do ano lectivo criada(s).` : '';
      toast.success(
        data.email_enviado
          ? `${data.aluno.nome} registado com o número ${data.aluno.numero}.${propinas} E-mail de activação enviado para ${data.aluno.email}.`
          : `${data.aluno.nome} registado com o número ${data.aluno.numero}.${propinas}`,
        { autoClose: 7000 }
      );
      if (data.erro_email) toast.warning(data.erro_email, { autoClose: 8000 });
      if (data.link_activacao) {
        setLinks((l) => [{ numero: data.aluno.numero, nome: data.aluno.nome, link: data.link_activacao }, ...l]);
      }
      setForm(VAZIO);
      setErros({});
      actualizarProximo();
      carregar();
    } catch (error) {
      setErros(error.response?.data?.erros || {});
      toast.error(error.response?.data?.message || 'Erro ao registar o estudante');
    } finally {
      setAGuardar(false);
    }
  };

  const lerFicheiro = (e) => {
    const ficheiro = e.target.files?.[0];
    if (!ficheiro) return;
    const leitor = new FileReader();
    leitor.onload = () => setTexto(String(leitor.result || ''));
    leitor.readAsText(ficheiro, 'utf-8');
    e.target.value = '';
  };

  const descarregarModelo = () => {
    // BOM para o Excel abrir os acentos correctamente
    const url = URL.createObjectURL(new Blob(['﻿' + MODELO_CSV], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'modelo-estudantes.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const importar = async (e) => {
    e.preventDefault();
    if (!texto.trim()) return toast.error('Cole a lista ou escolha um ficheiro CSV');
    setAGuardar(true);
    try {
      const { data } = await api.post('/admin/estudantes/importar', { texto });
      setResultadoImport(data);
      if (data.links_activacao?.length) setLinks((l) => [...data.links_activacao, ...l]);
      toast[data.criados.length ? 'success' : 'warning'](
        `${data.criados.length} estudante(s) registado(s)${data.erros.length ? `, ${data.erros.length} linha(s) com erro` : ''}`
      );
      if (data.criados.length && !data.erros.length) setTexto('');
      carregar();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Erro ao importar');
    } finally {
      setAGuardar(false);
    }
  };

  const reenviar = async (aluno) => {
    setAReenviar(aluno.id);
    try {
      const { data } = await api.post(`/admin/estudantes/${aluno.id}/reenviar-activacao`);
      if (data.link_activacao) {
        setLinks((l) => [{ numero: aluno.numero_matricula, nome: aluno.nome, link: data.link_activacao }, ...l]);
        toast.info('Novo link de activação gerado (o anterior deixou de funcionar)');
      } else if (data.email_enviado) {
        toast.success(`E-mail de activação reenviado para ${aluno.email}`);
      } else {
        toast.warning(data.erro_email || 'Não foi possível enviar o e-mail');
      }
      carregar();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Erro ao reenviar');
    } finally {
      setAReenviar(null);
    }
  };

  const erro = (campo) => (erros[campo] ? <p className="mt-1 text-xs text-red-600">{erros[campo]}</p> : null);
  const cls = (campo) => `${campoCls} ${erros[campo] ? 'border-red-400' : ''}`;
  const { resumo } = lista;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h1 className="page-title">Estudantes</h1>
          <p className="page-subtitle">
            Só a secretaria regista estudantes. Cada estudante recebe um e-mail para activar a conta e escolher a sua senha.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <button
            type="button"
            onClick={() => setPainel(painel === 'novo' ? null : 'novo')}
            className="btn-primary text-sm"
            aria-expanded={painel === 'novo'}
          >
            <IconeAdicionar /> Novo estudante
          </button>
          <button
            type="button"
            onClick={() => setPainel(painel === 'importar' ? null : 'importar')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-accent-700 bg-accent-50 ring-1 ring-inset ring-accent-200 hover:bg-accent-100"
            aria-expanded={painel === 'importar'}
          >
            <IconeLista /> Importar lista
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <Indicador icone={IconeUtilizadores} tom="verde" titulo="Estudantes" valor={resumo.total} detalhe="Registados" />
        <Indicador icone={IconeSucesso} tom="areia" titulo="Contas activas" valor={resumo.activas} detalhe="Já escolheram a senha" />
        <Indicador icone={IconeRelogio} tom="laranja" titulo="Por activar" valor={resumo.por_activar} detalhe="À espera do e-mail" />
      </div>

      <LinksActivacao links={links} onFechar={() => setLinks([])} />

      {/* Novo estudante */}
      {painel === 'novo' && (
        <form onSubmit={registar} className="card space-y-4" noValidate>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Registar estudante</h2>
              <p className="text-sm text-gray-500">O estudante recebe por e-mail o número e o link para escolher a senha.</p>
            </div>
            <button type="button" onClick={() => setPainel(null)} className="text-gray-400 hover:text-gray-600" aria-label="Fechar">
              <IconeFechar />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <span className="block text-xs font-medium text-gray-600 mb-1">Número de estudante</span>
              <div className="flex items-center h-[38px] px-3 rounded-lg border border-dashed border-primary-300 bg-primary-50 font-mono font-semibold tracking-[0.2em] text-primary-800"
                aria-live="polite">
                {proximoNumero || '······'}
              </div>
              <p className="mt-1 text-xs text-gray-400">Atribuído automaticamente, a seguir ao último</p>
            </div>
            <div className="lg:col-span-2">
              <label htmlFor="e-nome" className="block text-xs font-medium text-gray-600 mb-1">Nome completo</label>
              <input id="e-nome" name="nome" value={form.nome} onChange={alterar} className={cls('nome')} placeholder="Nome como no BI" />
              {erro('nome')}
            </div>
            <div>
              <label htmlFor="e-email" className="block text-xs font-medium text-gray-600 mb-1">E-mail</label>
              <input id="e-email" name="email" type="email" value={form.email} onChange={alterar} className={cls('email')} placeholder="nome@aluno.ispeka.ao" />
              {erro('email') || <p className="mt-1 text-xs text-gray-400">Recebe aqui o link de activação</p>}
            </div>
            <div>
              <label htmlFor="e-bi" className="block text-xs font-medium text-gray-600 mb-1">Bilhete de identidade</label>
              <input id="e-bi" name="bi" value={form.bi} onChange={alterar} className={`${cls('bi')} uppercase`} placeholder="001234567LA045" />
              {erro('bi')}
            </div>
            <div>
              <label htmlFor="e-tel" className="block text-xs font-medium text-gray-600 mb-1">Telefone</label>
              <input id="e-tel" name="telefone" type="tel" value={form.telefone} onChange={alterar} className={cls('telefone')} placeholder="923 456 789" />
              {erro('telefone')}
            </div>
            <div className="sm:col-span-2 lg:col-span-1">
              <label htmlFor="e-curso" className="block text-xs font-medium text-gray-600 mb-1">Curso</label>
              <select id="e-curso" name="curso_id" value={form.curso_id} onChange={alterar} className={cls('curso_id')}>
                <option value="">Escolha o curso</option>
                {cursos.map((c) => (
                  <option key={c.id} value={c.id}>{c.nome}</option>
                ))}
              </select>
              {erro('curso_id')}
            </div>
            <div className="sm:col-span-2">
              <span className="block text-xs font-medium text-gray-600 mb-1">Período</span>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Período">
                {Object.entries(PERIODOS).map(([id, nome]) => {
                  const Icone = ICONE_PERIODO[id];
                  const activo = form.periodo === id;
                  return (
                    <button key={id} type="button" role="radio" aria-checked={activo}
                      onClick={() => { setForm((f) => ({ ...f, periodo: id })); setErros((x) => ({ ...x, periodo: undefined })); }}
                      className={`flex items-center justify-center gap-2 rounded-lg border-2 px-2 py-2 text-sm font-semibold transition-colors ${
                        activo ? 'border-primary-600 bg-primary-50 text-primary-800' : 'border-gray-200 text-gray-600 hover:border-primary-300'
                      }`}>
                      <Icone /> {nome}
                    </button>
                  );
                })}
              </div>
              {erro('periodo')}
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
            <p className="flex items-center gap-2 text-xs text-gray-500">
              <IconeCadeado /> A senha é escolhida pelo estudante — a secretaria nunca a conhece.
            </p>
            <button type="submit" disabled={aGuardar} className="btn-primary text-sm disabled:opacity-60">
              {aGuardar ? <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" /> : <IconeEnviar />}
              Registar e enviar activação
            </button>
          </div>
        </form>
      )}

      {/* Importar lista */}
      {painel === 'importar' && (
        <form onSubmit={importar} className="card space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Importar lista de estudantes</h2>
              <p className="text-sm text-gray-500">
                Uma linha por estudante: <span className="font-mono text-xs">nome;email;bi;telefone;curso;periodo</span>.
                Os números de estudante são atribuídos automaticamente, em sequência. Pode copiar do Excel ou escolher um ficheiro CSV.
              </p>
            </div>
            <button type="button" onClick={() => setPainel(null)} className="text-gray-400 hover:text-gray-600" aria-label="Fechar">
              <IconeFechar />
            </button>
          </div>

          <textarea rows={7} value={texto} onChange={(e) => setTexto(e.target.value)} className={`${campoCls} font-mono text-xs`}
            placeholder={MODELO_CSV} aria-label="Lista de estudantes" />

          <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 cursor-pointer">
                Escolher ficheiro CSV
                <input type="file" accept=".csv,.txt,text/csv" onChange={lerFicheiro} className="sr-only" />
              </label>
              <button type="button" onClick={descarregarModelo} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-primary-700 hover:bg-primary-50">
                <IconeDescarregar /> Modelo CSV
              </button>
            </div>
            <button type="submit" disabled={aGuardar} className="btn-primary text-sm disabled:opacity-60">
              {aGuardar ? <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" /> : <IconeEnviar />}
              Importar e enviar activações
            </button>
          </div>

          {resultadoImport && (
            <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm space-y-2" role="status">
              <p className="flex items-center gap-2 font-medium text-gray-800">
                <IconeVisto className="text-primary-600" /> {resultadoImport.criados.length} registado(s)
                {resultadoImport.criados.length > 0 && (
                  <span className="font-normal text-gray-600">
                    {' '}— números{' '}
                    <span className="font-mono">
                      {resultadoImport.criados[0].numero}
                      {resultadoImport.criados.length > 1 ? ` a ${resultadoImport.criados[resultadoImport.criados.length - 1].numero}` : ''}
                    </span>
                  </span>
                )}
              </p>
              {resultadoImport.erros.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-gray-500">
                        <th className="py-1 pr-3 font-semibold">Linha</th>
                        <th className="py-1 pr-3 font-semibold">Nome</th>
                        <th className="py-1 font-semibold">Motivo</th>
                      </tr>
                    </thead>
                    <tbody className="text-red-700">
                      {resultadoImport.erros.map((e) => (
                        <tr key={e.linha}>
                          <td className="py-1 pr-3">{e.linha}</td>
                          <td className="py-1 pr-3">{e.nome || '—'}</td>
                          <td className="py-1">{e.mensagem}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </form>
      )}

      {/* Lista */}
      <div className="card p-0 overflow-hidden">
        <div className="px-6 py-4 border-b grid grid-cols-1 md:grid-cols-[1fr_14rem_12rem] gap-3">
          <div className="relative">
            <IconePesquisar className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Pesquisar"
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
              placeholder="Número, nome, e-mail ou BI" />
          </div>
          <select value={cursoFiltro} onChange={(e) => { setCursoFiltro(e.target.value); setPagina(1); }} className={campoCls} aria-label="Curso">
            <option value="">Todos os cursos</option>
            {cursos.map((c) => (
              <option key={c.id} value={c.id}>{c.nome}</option>
            ))}
          </select>
          <select value={estado} onChange={(e) => { setEstado(e.target.value); setPagina(1); }} className={campoCls} aria-label="Estado da conta">
            <option value="">Todas as contas</option>
            <option value="activa">Activas</option>
            <option value="por_activar">Por activar</option>
            <option value="bloqueada">Bloqueadas</option>
          </select>
        </div>

        {lista.dados.length === 0 && !loading ? (
          <div className="text-center py-12 text-gray-500">
            <IconeUtilizadores className="mx-auto text-4xl mb-3 text-gray-300" />
            <p>{pesquisa || cursoFiltro || estado ? 'Nenhum estudante encontrado.' : 'Ainda não há estudantes registados.'}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[52rem]">
              <thead className="bg-gray-50 border-b">
                <tr className="text-left text-gray-600">
                  <th className="py-3 px-4 font-semibold">Número</th>
                  <th className="py-3 px-4 font-semibold">Estudante</th>
                  <th className="py-3 px-4 font-semibold">Curso</th>
                  <th className="py-3 px-4 font-semibold">Conta</th>
                  <th className="py-3 px-4 font-semibold">Registado</th>
                  <th className="py-3 px-4"></th>
                </tr>
              </thead>
              <tbody className={loading ? 'opacity-60' : ''}>
                {lista.dados.map((a) => (
                  <tr key={a.id} className="border-b hover:bg-gray-50">
                    <td className="py-3 px-4 font-mono font-semibold tracking-wider text-gray-900 whitespace-nowrap">{a.numero_matricula}</td>
                    <td className="py-3 px-4">
                      <span className="block font-medium text-gray-800">{a.nome}</span>
                      <span className="text-xs text-gray-500">{a.email}</span>
                    </td>
                    <td className="py-3 px-4 text-gray-700">
                      {a.curso_nome || '—'}
                      {a.periodo && <span className="block text-xs text-gray-500">{PERIODOS[a.periodo]}</span>}
                    </td>
                    <td className="py-3 px-4">
                      {a.estado === 'activa' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2 py-0.5 text-xs font-semibold text-primary-700 ring-1 ring-inset ring-primary-200">
                          <IconeVisto /> Activa
                        </span>
                      )}
                      {a.estado === 'bloqueada' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700 ring-1 ring-inset ring-red-200">
                          <IconeCadeado /> Bloqueada
                        </span>
                      )}
                      {a.estado === 'por_activar' && (
                        <>
                          <span className="inline-flex items-center gap-1 rounded-full bg-accent-50 px-2 py-0.5 text-xs font-semibold text-accent-700 ring-1 ring-inset ring-accent-200">
                            <IconeEmail /> Por activar
                          </span>
                          <span className="block text-[11px] text-gray-500 mt-1">
                            {a.activacao_expira_em && new Date(a.activacao_expira_em) > new Date()
                              ? `Link válido até ${formatDateTime(a.activacao_expira_em)}`
                              : 'Link expirado'}
                          </span>
                        </>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-gray-500 whitespace-nowrap">{a.criado_em ? formatDateTime(a.criado_em) : '—'}</td>
                    <td className="py-3 px-4 text-right">
                      {a.estado === 'por_activar' && (
                        <button type="button" onClick={() => reenviar(a)} disabled={aReenviar === a.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-primary-700 hover:bg-primary-50 disabled:opacity-50 whitespace-nowrap">
                          {aReenviar === a.id ? <span className="animate-spin rounded-full h-3 w-3 border-b-2 border-primary-600" /> : <IconeEnviar />}
                          Reenviar activação
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Paginacao pagina={pagina} porPagina={porPagina} total={lista.total} onPagina={setPagina}
          onPorPagina={(n) => { setPorPagina(n); setPagina(1); }} />
      </div>
    </div>
  );
}

export default AdminEstudantes;
