import { useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { formatCurrency } from '../utils/formato';
import usePaginacao from '../hooks/usePaginacao';
import Paginacao from './Paginacao';
import { IconePesquisar, IconeRelogio, IconeAviso } from './Icones';

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];
const campoCls =
  'w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm focus:ring-2 focus:ring-primary-500 outline-none';
const dataCurta = (d) => new Date(d).toLocaleDateString('pt-AO', { day: '2-digit', month: '2-digit', year: 'numeric' });

const diasAtraso = (vencimento) => {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const v = new Date(vencimento);
  v.setHours(0, 0, 0, 0);
  return Math.round((hoje - v) / 86400000);
};

function Estado({ propina }) {
  if (propina.status === 'atrasado') {
    const dias = diasAtraso(propina.data_vencimento);
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700 ring-1 ring-inset ring-red-200 whitespace-nowrap">
        <IconeAviso /> Atrasada{dias > 0 ? ` · ${dias} dia${dias === 1 ? '' : 's'}` : ''}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-200 whitespace-nowrap">
      <IconeRelogio /> Pendente
    </span>
  );
}

function Total({ propina, alinhar = 'right' }) {
  return (
    <div className={alinhar === 'right' ? 'text-right' : ''}>
      <span className="font-semibold text-gray-900 tabular whitespace-nowrap">{formatCurrency(propina.valor_total)}</span>
      {Number(propina.multa) > 0 && (
        <span className="block text-xs text-red-600 tabular whitespace-nowrap">inclui multa {formatCurrency(propina.multa)}</span>
      )}
    </div>
  );
}

/**
 * Propinas por pagar (pendentes e atrasadas) para o administrador.
 * Computador: tabela compacta. Telemóvel: cartões. Atrasadas primeiro.
 */
function PropinasEmDivida({ cursos = [], actualizar = 0 }) {
  const [propinas, setPropinas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cursoId, setCursoId] = useState('');
  const [estado, setEstado] = useState('todas');
  const [q, setQ] = useState('');

  useEffect(() => {
    let activo = true;
    setLoading(true);
    api
      .get(`/admin/propinas-pendentes${cursoId ? `?curso_id=${cursoId}` : ''}`)
      .then((r) => activo && setPropinas(r.data))
      .catch(() => activo && setPropinas([]))
      .finally(() => activo && setLoading(false));
    return () => {
      activo = false;
    };
  }, [cursoId, actualizar]);

  const contagem = useMemo(
    () => ({
      todas: propinas.length,
      atrasado: propinas.filter((p) => p.status === 'atrasado').length,
      pendente: propinas.filter((p) => p.status !== 'atrasado').length
    }),
    [propinas]
  );

  const filtradas = useMemo(() => {
    const termo = q.trim().toLowerCase();
    return propinas
      .filter((p) => estado === 'todas' || (estado === 'atrasado' ? p.status === 'atrasado' : p.status !== 'atrasado'))
      .filter((p) => !termo || p.aluno_nome.toLowerCase().includes(termo) || String(p.numero_matricula).toLowerCase().includes(termo))
      .sort((a, b) => (a.status === 'atrasado' ? 0 : 1) - (b.status === 'atrasado' ? 0 : 1) || new Date(a.data_vencimento) - new Date(b.data_vencimento));
  }, [propinas, estado, q]);

  const totalDivida = filtradas.reduce((s, p) => s + Number(p.valor_total || 0), 0);
  const pag = usePaginacao(filtradas, 10);
  const { setPagina } = pag;
  useEffect(() => setPagina(1), [cursoId, estado, q, setPagina]);

  const SEPARADORES = [
    ['todas', 'Todas'],
    ['atrasado', 'Atrasadas'],
    ['pendente', 'Pendentes']
  ];

  return (
    <div className="card p-0 overflow-hidden">
      <div className="p-4 sm:p-6 space-y-4 border-b">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
          <div>
            <h2 className="section-title">Propinas pendentes e atrasadas</h2>
            <p className="text-sm text-gray-500">
              {filtradas.length} propina(s) · em dívida{' '}
              <strong className="text-gray-800 tabular">{formatCurrency(totalDivida)}</strong>
            </p>
          </div>
          {loading && <span className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary-500" />}
        </div>

        <div className="flex gap-1 rounded-lg bg-gray-100 p-1 w-full sm:w-fit" role="tablist">
          {SEPARADORES.map(([id, nome]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={estado === id}
              onClick={() => setEstado(id)}
              className={`flex-1 sm:flex-none px-3 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                estado === id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {nome}{' '}
              <span className={`tabular ${id === 'atrasado' && contagem.atrasado ? 'text-red-600' : 'text-gray-400'}`}>
                {contagem[id]}
              </span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_16rem] gap-2">
          <div className="relative">
            <IconePesquisar className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className={`${campoCls} pl-9`}
              placeholder="Nome ou número de estudante"
              aria-label="Pesquisar estudante"
            />
          </div>
          <select value={cursoId} onChange={(e) => setCursoId(e.target.value)} className={campoCls} aria-label="Curso">
            <option value="">Todos os cursos</option>
            {cursos.map((c) => (
              <option key={c.id} value={c.id}>{c.nome}</option>
            ))}
          </select>
        </div>
      </div>

      {filtradas.length === 0 && !loading ? (
        <div className="text-center py-10 text-gray-500 text-sm">
          {propinas.length === 0 ? 'Não há propinas por pagar. 🎉' : 'Nenhuma propina corresponde aos filtros.'}
        </div>
      ) : (
        <>
          {/* Telemóvel, tablet e portátil pequeno: cartões */}
          <ul className="xl:hidden divide-y">
            {pag.itens.map((p) => (
              <li key={p.id} className="px-4 py-3 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 truncate">{p.aluno_nome}</p>
                    <p className="text-xs text-gray-500">
                      <span className="font-mono">{p.numero_matricula}</span> · {p.curso_nome || '—'}
                    </p>
                  </div>
                  <Estado propina={p} />
                </div>
                <div className="flex items-end justify-between gap-3">
                  <p className="text-sm text-gray-700">
                    {MESES[p.mes - 1]} {p.ano_letivo}
                    <span className="block text-xs text-gray-500">Vence {dataCurta(p.data_vencimento)}</span>
                  </p>
                  <Total propina={p} />
                </div>
              </li>
            ))}
          </ul>

          {/* Ecrã largo: tabela compacta */}
          <div className="hidden xl:block">
            <table className="w-full text-sm table-fixed">
              <colgroup>
                <col className="w-[30%]" />
                <col className="w-[20%]" />
                <col className="w-[17%]" />
                <col className="w-[16%]" />
                <col className="w-[17%]" />
              </colgroup>
              <thead className="bg-gray-50 border-b">
                <tr className="text-left text-gray-600">
                  <th className="py-3 px-4 font-semibold">Estudante</th>
                  <th className="py-3 px-4 font-semibold">Curso</th>
                  <th className="py-3 px-4 font-semibold">Propina</th>
                  <th className="py-3 px-4 font-semibold text-right">Total</th>
                  <th className="py-3 px-4 font-semibold">Estado</th>
                </tr>
              </thead>
              <tbody>
                {pag.itens.map((p) => (
                  <tr key={p.id} className="border-b hover:bg-gray-50 align-top">
                    <td className="py-3 px-4">
                      <span className="block font-medium text-gray-900 truncate" title={p.aluno_nome}>{p.aluno_nome}</span>
                      <span className="text-xs text-gray-500 font-mono">{p.numero_matricula}</span>
                    </td>
                    <td className="py-3 px-4 text-gray-700">
                      <span className="block truncate" title={p.curso_nome}>{p.curso_nome || '—'}</span>
                    </td>
                    <td className="py-3 px-4 text-gray-700">
                      {MESES[p.mes - 1]} {p.ano_letivo}
                      <span className="block text-xs text-gray-500">Vence {dataCurta(p.data_vencimento)}</span>
                    </td>
                    <td className="py-3 px-4">
                      <Total propina={p} />
                    </td>
                    <td className="py-3 px-4">
                      <Estado propina={p} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Paginacao {...pag.props} />
    </div>
  );
}

export default PropinasEmDivida;
