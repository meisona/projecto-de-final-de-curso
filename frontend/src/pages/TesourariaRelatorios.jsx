import { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import api from '../services/api';
import { descarregarFicheiro } from '../services/ficheiros';
import { formatCurrency, formatDateTime } from '../utils/formato';
import Indicador from '../components/Indicador';
import Paginacao from '../components/Paginacao';
import usePaginacao from '../hooks/usePaginacao';
import {
  IconeExcel, IconeReciboPdf, IconeCarteira, IconeRecibo, IconeUtilizadores, IconeAviso,
  IconeCurso, IconeCalendario
} from '../components/Icones';

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

const mesActual = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const selectCls =
  'w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm focus:ring-2 focus:ring-primary-500 outline-none';

/**
 * Relatório mensal de pagamentos de propinas, com filtro por curso.
 * Pré-visualização no ecrã e exportação em Excel ou PDF.
 */
function TesourariaRelatorios() {
  const [periodo, setPeriodo] = useState(mesActual);
  const [cursoId, setCursoId] = useState('');
  const [cursos, setCursos] = useState([]);
  const [relatorio, setRelatorio] = useState(null);
  const [loading, setLoading] = useState(true);
  const [aExportar, setAExportar] = useState(null); // 'xlsx' | 'pdf' | null

  const [ano, mes] = (periodo || mesActual()).split('-').map(Number);
  const query = useMemo(() => {
    const p = new URLSearchParams({ ano, mes });
    if (cursoId) p.set('curso_id', cursoId);
    return p.toString();
  }, [ano, mes, cursoId]);

  useEffect(() => {
    api.get('/cursos').then((res) => setCursos(res.data)).catch(() => setCursos([]));
  }, []);

  useEffect(() => {
    let activo = true;
    setLoading(true);
    api
      .get(`/tesouraria/relatorios/pagamentos?${query}`)
      .then((res) => activo && setRelatorio(res.data))
      .catch((e) => activo && toast.error(e.response?.data?.message || 'Erro ao carregar o relatório'))
      .finally(() => activo && setLoading(false));
    return () => {
      activo = false;
    };
  }, [query]);

  const pag = usePaginacao(relatorio?.linhas || [], 10);

  const exportar = async (formato) => {
    setAExportar(formato);
    try {
      const nome = await descarregarFicheiro(
        `/tesouraria/relatorios/pagamentos?${query}&formato=${formato}`,
        `relatorio.${formato}`
      );
      toast.success(`Relatório exportado: ${nome}`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setAExportar(null);
    }
  };

  const titulo = `${MESES[mes - 1]} de ${ano}`;
  const nomeCurso = cursoId ? cursos.find((c) => String(c.id) === String(cursoId))?.nome : 'Todos os cursos';
  const totais = relatorio?.totais;
  const maiorTotal = Math.max(...(relatorio?.resumo || []).map((g) => g.total), 1);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Relatório de Pagamentos</h1>
        <p className="page-subtitle">
          Propinas pagas em cada mês, por curso. Exporte em Excel ou PDF para arquivo ou para a direcção.
        </p>
      </div>

      {/* Filtros + exportação */}
      <div className="card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
        <div>
          <label htmlFor="rel-mes" className="block text-xs font-medium text-gray-600 mb-1">Mês</label>
          <input
            id="rel-mes"
            type="month"
            value={periodo}
            max={mesActual()}
            onChange={(e) => setPeriodo(e.target.value || mesActual())}
            className={selectCls}
          />
        </div>
        <div>
          <label htmlFor="rel-curso" className="block text-xs font-medium text-gray-600 mb-1">Curso</label>
          <select id="rel-curso" value={cursoId} onChange={(e) => setCursoId(e.target.value)} className={selectCls}>
            <option value="">Todos os cursos</option>
            {cursos.map((c) => (
              <option key={c.id} value={c.id}>{c.nome}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:col-span-2">
          <button
            type="button"
            onClick={() => exportar('xlsx')}
            disabled={!!aExportar || loading}
            className="btn-primary text-sm disabled:opacity-60"
          >
            {aExportar === 'xlsx' ? <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" /> : <IconeExcel />}
            Exportar Excel
          </button>
          <button
            type="button"
            onClick={() => exportar('pdf')}
            disabled={!!aExportar || loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-accent-700 bg-accent-50 ring-1 ring-inset ring-accent-200 hover:bg-accent-100 disabled:opacity-60 transition-colors"
          >
            {aExportar === 'pdf' ? <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-accent-600" /> : <IconeReciboPdf />}
            Exportar PDF
          </button>
        </div>
      </div>

      <p className="text-sm text-gray-600 flex items-center gap-2">
        <IconeCalendario className="text-gray-400" />
        <span>
          <strong className="text-gray-800">{titulo}</strong> · {nomeCurso}
          <span className="text-gray-400"> — conta os pagamentos confirmados com data de pagamento neste mês</span>
        </span>
      </p>

      {/* Indicadores */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Indicador icone={IconeCarteira} tom="verde" titulo="Total recebido" valor={totais ? formatCurrency(totais.total) : '—'} detalhe="Propinas + multas" />
        <Indicador icone={IconeRecibo} tom="laranja" titulo="Pagamentos" valor={totais?.pagamentos ?? '—'} detalhe="Propinas pagas no mês" />
        <Indicador icone={IconeUtilizadores} tom="areia" titulo="Estudantes" valor={totais?.alunos ?? '—'} detalhe="Que pagaram no mês" />
        <Indicador icone={IconeAviso} tom="vermelho" titulo="Multas" valor={totais ? formatCurrency(totais.multa) : '—'} detalhe="Incluídas no total" />
      </div>

      {loading && !relatorio ? (
        <div className="card flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500"></div>
        </div>
      ) : relatorio && relatorio.linhas.length === 0 ? (
        <div className="card text-center py-12 text-gray-500">
          <IconeRecibo className="mx-auto text-4xl mb-3 text-gray-300" />
          <p className="font-medium text-gray-700">Sem pagamentos em {titulo}</p>
          <p className="text-sm">Escolha outro mês ou outro curso.</p>
        </div>
      ) : relatorio ? (
        <>
          {/* Resumo por curso */}
          <div className="card p-0 overflow-hidden">
            <div className="px-6 py-4 border-b">
              <h2 className="section-title">Resumo por curso</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[40rem]">
                <thead className="bg-gray-50 border-b">
                  <tr className="text-left text-gray-600">
                    <th className="py-3 px-4 font-semibold">Curso</th>
                    <th className="py-3 px-4 font-semibold text-right">Pagamentos</th>
                    <th className="py-3 px-4 font-semibold text-right">Estudantes</th>
                    <th className="py-3 px-4 font-semibold text-right">Multas</th>
                    <th className="py-3 px-4 font-semibold text-right">Total recebido</th>
                    <th className="py-3 px-4 font-semibold w-40">Peso no mês</th>
                  </tr>
                </thead>
                <tbody>
                  {relatorio.resumo.map((g) => (
                    <tr key={g.curso} className="border-b">
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-2 font-medium text-gray-800">
                          <IconeCurso className="text-primary-600" />
                          {g.curso}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right tabular">{g.pagamentos}</td>
                      <td className="py-3 px-4 text-right tabular">{g.alunos}</td>
                      <td className="py-3 px-4 text-right tabular text-gray-600">{g.multa ? formatCurrency(g.multa) : '-'}</td>
                      <td className="py-3 px-4 text-right tabular font-semibold text-gray-900">{formatCurrency(g.total)}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 rounded-full bg-gray-100 overflow-hidden">
                            <div className="h-full rounded-full bg-primary-600" style={{ width: `${(g.total / maiorTotal) * 100}%` }} />
                          </div>
                          <span className="text-xs text-gray-500 tabular w-9 text-right">
                            {Math.round((g.total / (totais.total || 1)) * 100)}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-primary-50/60 font-semibold text-primary-800">
                    <td className="py-3 px-4">Total</td>
                    <td className="py-3 px-4 text-right tabular">{totais.pagamentos}</td>
                    <td className="py-3 px-4 text-right tabular">{totais.alunos}</td>
                    <td className="py-3 px-4 text-right tabular">{formatCurrency(totais.multa)}</td>
                    <td className="py-3 px-4 text-right tabular">{formatCurrency(totais.total)}</td>
                    <td className="py-3 px-4"></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Detalhe dos pagamentos */}
          <div className="card p-0 overflow-hidden">
            <div className="px-6 py-4 border-b flex items-center justify-between gap-3">
              <h2 className="section-title">Pagamentos do mês</h2>
              {loading && <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary-500"></div>}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[56rem]">
                <thead className="bg-gray-50 border-b">
                  <tr className="text-left text-gray-600">
                    <th className="py-3 px-4 font-semibold">Data</th>
                    <th className="py-3 px-4 font-semibold">Recibo</th>
                    <th className="py-3 px-4 font-semibold">Estudante</th>
                    <th className="py-3 px-4 font-semibold">Curso</th>
                    <th className="py-3 px-4 font-semibold">Propina</th>
                    <th className="py-3 px-4 font-semibold">Método</th>
                    <th className="py-3 px-4 font-semibold text-right">Multa</th>
                    <th className="py-3 px-4 font-semibold text-right">Total pago</th>
                  </tr>
                </thead>
                <tbody>
                  {pag.itens.map((l) => (
                    <tr key={l.id} className="border-b hover:bg-gray-50">
                      <td className="py-3 px-4 whitespace-nowrap text-xs text-gray-600">{formatDateTime(l.data_pagamento)}</td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs text-gray-700">{l.recibo}</td>
                      <td className="py-3 px-4">
                        <span className="block font-medium text-gray-800">{l.aluno_nome}</span>
                        <span className="text-xs text-gray-500">{l.numero_matricula}</span>
                      </td>
                      <td className="py-3 px-4 text-gray-700">{l.curso_nome}</td>
                      <td className="py-3 px-4 whitespace-nowrap text-gray-700">{l.mes_referencia}</td>
                      <td className="py-3 px-4 whitespace-nowrap text-gray-600">{l.metodo}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap tabular text-gray-600">
                        {l.multa ? formatCurrency(l.multa) : '-'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap tabular font-semibold text-gray-900">
                        {formatCurrency(l.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Paginacao {...pag.props} />
          </div>
        </>
      ) : null}
    </div>
  );
}

export default TesourariaRelatorios;
