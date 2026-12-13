import { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-toastify';
import { IconePesquisar, IconeSeguinte as IconeAbrir } from '../components/Icones';
import api from '../services/api';
import DetalheCarteira from '../components/DetalheCarteira';
import Paginacao from '../components/Paginacao';
import { formatCurrency, formatDateTime } from '../utils/formato';

const POR_PAGINA = 10;

function TesourariaCarteiras() {
  const [pesquisa, setPesquisa] = useState('');
  const [termo, setTermo] = useState('');
  const [soComSaldo, setSoComSaldo] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(POR_PAGINA);
  const [resultado, setResultado] = useState({ dados: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [alunoAberto, setAlunoAberto] = useState(null);

  useEffect(() => {
    const params = new URLSearchParams({ page: pagina, limit: porPagina });
    if (termo) params.set('q', termo);
    if (soComSaldo) params.set('com_saldo', '1');

    setLoading(true);
    api
      .get(`/tesouraria/carteiras?${params}`)
      .then((res) => setResultado(res.data))
      .catch(() => toast.error('Erro ao carregar carteiras'))
      .finally(() => setLoading(false));
  }, [termo, soComSaldo, pagina, porPagina]);

  const fecharDetalhe = useCallback(() => setAlunoAberto(null), []);

  return (
    <div className="space-y-6">
      <h1 className="page-title">Carteiras dos Alunos</h1>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setPagina(1);
          setTermo(pesquisa.trim());
        }}
        className="card flex flex-col md:flex-row gap-3 md:items-center"
      >
        <div className="relative flex-1">
          <IconePesquisar className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={pesquisa}
            onChange={(e) => setPesquisa(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
            placeholder="Nome, matrícula ou e-mail do aluno"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            className="w-4 h-4 accent-primary-500"
            checked={soComSaldo}
            onChange={(e) => {
              setPagina(1);
              setSoComSaldo(e.target.checked);
            }}
          />
          Só com saldo
        </label>
        <button type="submit" className="btn-primary text-sm">Pesquisar</button>
      </form>

      <div className="card p-0 overflow-hidden">
        <div className="px-6 py-4 border-b flex items-center justify-between">
          <span className="text-sm text-gray-600">{resultado.total} aluno(s)</span>
          {loading && <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary-500"></div>}
        </div>

        {resultado.dados.length === 0 ? (
          <div className="text-center py-10 text-gray-500">
            {loading ? 'A carregar…' : 'Nenhuma carteira encontrada.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm [&_td]:whitespace-nowrap">
              <thead className="bg-gray-50 border-b">
                <tr className="text-left text-gray-600">
                  <th className="py-3 px-4 font-semibold">Aluno</th>
                  <th className="py-3 px-4 font-semibold">Curso</th>
                  <th className="py-3 px-4 font-semibold text-right">Total carregado</th>
                  <th className="py-3 px-4 font-semibold text-right">Total gasto</th>
                  <th className="py-3 px-4 font-semibold text-right">Saldo</th>
                  <th className="py-3 px-4 font-semibold">Último movimento</th>
                  <th className="py-3 px-4"></th>
                </tr>
              </thead>
              <tbody>
                {resultado.dados.map((c) => (
                  <tr
                    key={c.aluno_id}
                    onClick={() => setAlunoAberto(c.aluno_id)}
                    className="border-b hover:bg-gray-50 cursor-pointer"
                  >
                    <td className="py-3 px-4">
                      <span className="font-medium text-gray-800 block">{c.aluno_nome}</span>
                      <span className="text-xs text-gray-500">{c.numero_matricula}</span>
                    </td>
                    <td className="py-3 px-4 text-gray-600">{c.curso_nome || '-'}</td>
                    <td className="py-3 px-4 text-right text-green-600">{formatCurrency(c.total_creditos)}</td>
                    <td className="py-3 px-4 text-right text-red-600">{formatCurrency(c.total_debitos)}</td>
                    <td className="py-3 px-4 text-right font-bold text-gray-800">{formatCurrency(c.saldo)}</td>
                    <td className="py-3 px-4 text-gray-600 whitespace-nowrap">
                      {c.ultimo_movimento ? formatDateTime(c.ultimo_movimento) : 'Sem movimentos'}
                    </td>
                    <td className="py-3 px-4 text-gray-400">
                      <IconeAbrir />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Paginacao
          pagina={pagina}
          porPagina={porPagina}
          total={resultado.total}
          carregando={loading}
          onPagina={setPagina}
          onPorPagina={(n) => {
            setPorPagina(n);
            setPagina(1);
          }}
        />
      </div>

      <DetalheCarteira alunoId={alunoAberto} onFechar={fecharDetalhe} />
    </div>
  );
}

export default TesourariaCarteiras;
