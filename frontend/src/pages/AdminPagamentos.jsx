import { useState, useEffect } from 'react';
import usePaginacao from '../hooks/usePaginacao';
import Paginacao from '../components/Paginacao';
import { IconeFiltro, IconeDescarregar, IconeVer } from '../components/Icones';
import { toast } from 'react-toastify';
import api from '../services/api';

function AdminPagamentos() {
  const [pagamentos, setPagamentos] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filtros, setFiltros] = useState({
    status: '',
    curso_id: '',
    aluno_id: '',
    data_inicio: '',
    data_fim: ''
  });
  const [cursos, setCursos] = useState([]);
  const [alunos, setAlunos] = useState([]);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const pag = usePaginacao(pagamentos, 10);
  const { setPagina: setPaginaPag } = pag;
  useEffect(() => {
    setPaginaPag(1);
  }, [filtros, setPaginaPag]);

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    fetchPagamentos();
  }, [filtros]);

  const fetchData = async () => {
    try {
      const [cursosRes, alunosRes] = await Promise.all([
        api.get('/cursos'),
        api.get('/admin/alunos')
      ]);
      setCursos(cursosRes.data);
      setAlunos(alunosRes.data);
      setLoading(false);
    } catch (error) {
      console.error('Erro ao carregar dados:', error);
      toast.error('Erro ao carregar dados');
      setLoading(false);
    }
  };

  const fetchPagamentos = async () => {
    try {
      const params = new URLSearchParams();
      if (filtros.status) params.append('status', filtros.status);
      if (filtros.curso_id) params.append('curso_id', filtros.curso_id);
      if (filtros.aluno_id) params.append('aluno_id', filtros.aluno_id);
      if (filtros.data_inicio) params.append('data_inicio', filtros.data_inicio);
      if (filtros.data_fim) params.append('data_fim', filtros.data_fim);

      const response = await api.get(`/admin/pagamentos?${params}`);
      setPagamentos(response.data);

      // Fetch stats
      const statsRes = await api.get('/admin/pagamentos/stats');
      setStats(statsRes.data);
    } catch (error) {
      console.error('Erro ao carregar pagamentos:', error);
      toast.error('Erro ao carregar pagamentos');
    }
  };

  const handleFiltroChange = (campo, valor) => {
    setFiltros(prev => ({
      ...prev,
      [campo]: valor
    }));
  };

  const limparFiltros = () => {
    setFiltros({
      status: '',
      curso_id: '',
      aluno_id: '',
      data_inicio: '',
      data_fim: ''
    });
  };

  const formatCurrency = (value) => {
    return Number(value || 0).toLocaleString('pt-AO', {
      style: 'currency',
      currency: 'AOA',
      minimumFractionDigits: 0
    });
  };

  const formatDate = (date) => {
    if (!date) return '-';
    return new Date(date).toLocaleDateString('pt-AO');
  };

  const getMeses = () => [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  const exportarCSV = () => {
    const headers = ['ID', 'Aluno', 'Email', 'Matricula', 'Curso', 'Valor', 'Metodo', 'Data', 'Status'];
    const rows = pagamentos.map(p => [
      p.id,
      p.aluno_nome,
      p.aluno_email,
      p.numero_matricula,
      p.curso_nome,
      p.valor,
      p.metodo_pagamento,
      formatDate(p.data_pagamento),
      p.pagamento_status
    ]);

    const csv = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pagamentos_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="page-title">Pagamentos de Propinas</h1>
        <button
          onClick={exportarCSV}
          className="btn-secondary flex items-center gap-2"
        >
          <IconeDescarregar />
          Exportar CSV
        </button>
      </div>

      {/* Estatísticas */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="card">
            <p className="text-gray-500 text-sm">Total de Pagamentos</p>
            <p className="text-2xl font-bold text-gray-800">{stats.total_pagamentos || 0}</p>
          </div>

          <div className="card">
            <p className="text-gray-500 text-sm">Alunos com Pagamento</p>
            <p className="text-2xl font-bold text-gray-800">{stats.total_alunos_com_pagamento || 0}</p>
          </div>

          <div className="card">
            <p className="text-gray-500 text-sm">Total Recebido</p>
            <p className="text-xl font-bold text-green-600">{formatCurrency(stats.valor_total_recebido)}</p>
          </div>

          <div className="card">
            <p className="text-gray-500 text-sm">Ticket Médio</p>
            <p className="text-xl font-bold text-primary-600">{formatCurrency(stats.valor_medio_pagamento)}</p>
          </div>
        </div>
      )}

      {/* Filtros */}
      <div className="card">
        <div className="flex items-center gap-2 mb-4">
          <IconeFiltro className="text-gray-600" />
          <h2 className="text-lg font-semibold text-gray-800">Filtros</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select
              value={filtros.status}
              onChange={(e) => handleFiltroChange('status', e.target.value)}
              className="input-field w-full"
            >
              <option value="">Todos</option>
              <option value="confirmado">Confirmado</option>
              <option value="pendente">Pendente</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Curso</label>
            <select
              value={filtros.curso_id}
              onChange={(e) => handleFiltroChange('curso_id', e.target.value)}
              className="input-field w-full"
            >
              <option value="">Todos</option>
              {cursos.map(curso => (
                <option key={curso.id} value={curso.id}>{curso.nome}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Aluno</label>
            <select
              value={filtros.aluno_id}
              onChange={(e) => handleFiltroChange('aluno_id', e.target.value)}
              className="input-field w-full"
            >
              <option value="">Todos</option>
              {alunos.map(aluno => (
                <option key={aluno.id} value={aluno.id}>
                  {aluno.nome} ({aluno.numero_matricula})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Data Início</label>
            <input
              type="date"
              value={filtros.data_inicio}
              onChange={(e) => handleFiltroChange('data_inicio', e.target.value)}
              className="input-field w-full"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Data Fim</label>
            <input
              type="date"
              value={filtros.data_fim}
              onChange={(e) => handleFiltroChange('data_fim', e.target.value)}
              className="input-field w-full"
            />
          </div>

          <div className="flex items-end">
            <button
              onClick={limparFiltros}
              className="btn-secondary w-full"
            >
              Limpar Filtros
            </button>
          </div>
        </div>
      </div>

      {/* Tabela de Pagamentos */}
      <div className="card">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Pagamentos</h2>

        {pagamentos.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            Nenhum pagamento encontrado.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full [&_td]:whitespace-nowrap">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="text-left py-3 px-4 font-semibold text-gray-600">Aluno</th>
                  <th className="text-left py-3 px-4 font-semibold text-gray-600">Matrícula</th>
                  <th className="text-left py-3 px-4 font-semibold text-gray-600">Curso</th>
                  <th className="text-left py-3 px-4 font-semibold text-gray-600">Propina</th>
                  <th className="text-right py-3 px-4 font-semibold text-gray-600">Valor</th>
                  <th className="text-left py-3 px-4 font-semibold text-gray-600">Método</th>
                  <th className="text-left py-3 px-4 font-semibold text-gray-600">Data</th>
                  <th className="text-center py-3 px-4 font-semibold text-gray-600">Status</th>
                  <th className="text-center py-3 px-4 font-semibold text-gray-600">Ação</th>
                </tr>
              </thead>
              <tbody>
                {pag.itens.map((pagamento) => (
                  <tr key={pagamento.id} className="border-b hover:bg-gray-50">
                    <td className="py-3 px-4 font-medium text-gray-800">{pagamento.aluno_nome}</td>
                    <td className="py-3 px-4 text-gray-600">{pagamento.numero_matricula}</td>
                    <td className="py-3 px-4 text-gray-600">{pagamento.curso_nome || '-'}</td>
                    <td className="py-3 px-4 text-gray-600">
                      {getMeses()[pagamento.mes - 1]} {pagamento.ano_letivo}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold">{formatCurrency(pagamento.valor)}</td>
                    <td className="py-3 px-4 text-gray-600">
                      <span className="px-2 py-1 bg-gray-100 rounded text-xs">
                        {pagamento.metodo_pagamento}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-gray-600">{formatDate(pagamento.data_pagamento)}</td>
                    <td className="py-3 px-4 text-center">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        pagamento.pagamento_status === 'confirmado'
                          ? 'bg-green-100 text-green-600'
                          : 'bg-yellow-100 text-yellow-600'
                      }`}>
                        {pagamento.pagamento_status === 'confirmado' ? 'Confirmado' : 'Pendente'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => {
                          setSelectedPayment(pagamento);
                          setShowModal(true);
                        }}
                        className="text-primary-600 hover:text-primary-800 transition-colors"
                      >
                        <IconeVer size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Paginacao {...pag.props} className="-mx-4 sm:-mx-6 -mb-4 sm:-mb-6 mt-4" />
      </div>

      {/* Modal de Detalhes */}
      {showModal && selectedPayment && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-2xl w-full mx-4">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Detalhes do Pagamento</h2>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div>
                <p className="text-sm text-gray-600">Aluno</p>
                <p className="font-semibold text-gray-800">{selectedPayment.aluno_nome}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Email</p>
                <p className="font-semibold text-gray-800">{selectedPayment.aluno_email}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Matrícula</p>
                <p className="font-semibold text-gray-800">{selectedPayment.numero_matricula}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Curso</p>
                <p className="font-semibold text-gray-800">{selectedPayment.curso_nome || '-'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Propina</p>
                <p className="font-semibold text-gray-800">
                  {getMeses()[selectedPayment.mes - 1]} {selectedPayment.ano_letivo}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Data de Vencimento</p>
                <p className="font-semibold text-gray-800">{formatDate(selectedPayment.data_vencimento)}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Valor da Propina</p>
                <p className="font-semibold text-gray-800">{formatCurrency(selectedPayment.valor_total)}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Multa Aplicada</p>
                <p className={`font-semibold ${selectedPayment.tem_multa ? 'text-red-600' : 'text-gray-800'}`}>
                  {selectedPayment.tem_multa ? formatCurrency(selectedPayment.multa) : 'Sem multa'}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Valor Pago</p>
                <p className="font-semibold text-green-600 text-lg">{formatCurrency(selectedPayment.valor)}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Método de Pagamento</p>
                <p className="font-semibold text-gray-800">{selectedPayment.metodo_pagamento}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Data do Pagamento</p>
                <p className="font-semibold text-gray-800">{formatDate(selectedPayment.data_pagamento)}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Referência</p>
                <p className="font-semibold text-gray-800">{selectedPayment.referencia || '-'}</p>
              </div>
            </div>

            {selectedPayment.observacoes && (
              <div className="mb-6 p-4 bg-gray-50 rounded">
                <p className="text-sm text-gray-600 mb-2">Observações</p>
                <p className="text-gray-800">{selectedPayment.observacoes}</p>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowModal(false)}
                className="btn-secondary"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminPagamentos;
