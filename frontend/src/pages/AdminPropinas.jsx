import { useState, useEffect } from 'react';
import { IconeDesligado, IconeLigado, IconeCalendario, IconeCarteira } from '../components/Icones';
import { toast } from 'react-toastify';
import api from '../services/api';
import GerarPropinas from '../components/GerarPropinas';

function AdminPropinas() {
  const [propinas, setPropinas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filtroAno, setFiltroAno] = useState(new Date().getFullYear());

  useEffect(() => {
    fetchPropinas();
  }, []);

  const fetchPropinas = async () => {
    try {
      const response = await api.get('/admin/propinas');
      setPropinas(response.data);
      // Se o ano escolhido não tiver propinas, mostrar o mais recente que tenha
      const anos = [...new Set(response.data.map((p) => p.ano_letivo))];
      setFiltroAno((actual) => (anos.includes(actual) || anos.length === 0 ? actual : Math.max(...anos)));
    } catch (error) {
      toast.error('Erro ao carregar propinas');
    } finally {
      setLoading(false);
    }
  };

  const getMeses = () => [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  const togglePropinaAtiva = async (propinaId, ativoAtual) => {
    try {
      await api.patch(`/admin/propinas/${propinaId}/toggle`, {
        ativo: !ativoAtual
      });
      setPropinas(propinas.map(p => 
        p.id === propinaId ? { ...p, ativo: !ativoAtual } : p
      ));
      toast.success(!ativoAtual ? 'Propina ativada' : 'Propina desativada');
    } catch (error) {
      toast.error('Erro ao atualizar propina');
    }
  };

  const formatCurrency = (value) => {
    return Number(value || 0).toLocaleString('pt-AO', {
      style: 'currency',
      currency: 'AOA',
      minimumFractionDigits: 0
    });
  };

  const propinasFiltradas = propinas.filter(p => p.ano_letivo === filtroAno);
  const anosDisponiveis = [...new Set(propinas.map(p => p.ano_letivo))].sort((a, b) => b - a);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <h1 className="page-title">Gerenciar Propinas</h1>
        <p className="text-gray-600 text-sm">Ative/Desative os meses que os alunos devem pagar</p>
      </div>

      <GerarPropinas
        onGeradas={(ano) => {
          setFiltroAno(ano);
          fetchPropinas();
        }}
      />

      {/* Filtro de Ano */}
      <div className="card">
        <div className="flex items-center gap-4 flex-wrap">
          <label className="text-gray-700 font-medium">Filtrar por Ano:</label>
          <div className="flex gap-2">
            {anosDisponiveis.map(ano => (
              <button
                key={ano}
                onClick={() => setFiltroAno(ano)}
                className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                  filtroAno === ano
                    ? 'bg-primary-500 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {ano}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Tabela de Propinas */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full [&_td]:whitespace-nowrap">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left py-4 px-6 font-semibold text-gray-600">Mês</th>
                <th className="text-left py-4 px-6 font-semibold text-gray-600">Ano</th>
                <th className="text-left py-4 px-6 font-semibold text-gray-600">Descrição</th>
                <th className="text-left py-4 px-6 font-semibold text-gray-600">Valor</th>
                <th className="text-left py-4 px-6 font-semibold text-gray-600">Vencimento</th>
                <th className="text-left py-4 px-6 font-semibold text-gray-600">Total de Alunos</th>
                <th className="text-center py-4 px-6 font-semibold text-gray-600">Status</th>
                <th className="text-center py-4 px-6 font-semibold text-gray-600">Ação</th>
              </tr>
            </thead>
            <tbody>
              {propinasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan="8" className="text-center py-8 text-gray-500">
                    Nenhuma propina encontrada para o ano {filtroAno}
                  </td>
                </tr>
              ) : (
                propinasFiltradas.map((propina) => (
                  <tr key={propina.id} className="border-b hover:bg-gray-50">
                    <td className="py-4 px-6 font-medium text-gray-800">
                      {getMeses()[propina.mes - 1]}
                    </td>
                    <td className="py-4 px-6 text-gray-600">{propina.ano_letivo}</td>
                    <td className="py-4 px-6 text-gray-600">{propina.descricao}</td>
                    <td className="py-4 px-6 font-semibold text-gray-800">
                      {formatCurrency(propina.valor)}
                    </td>
                    <td className="py-4 px-6 text-gray-600">
                      {new Date(propina.data_vencimento).toLocaleDateString('pt-AO')}
                    </td>
                    <td className="py-4 px-6 text-center text-gray-600">
                      <span className="bg-primary-100 text-primary-700 px-3 py-1 rounded-full text-sm font-medium">
                        {propina.total_alunos || 0}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-center">
                      <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                        propina.ativo
                          ? 'bg-green-100 text-green-700'
                          : 'bg-gray-100 text-gray-600'
                      }`}>
                        {propina.ativo ? '✓ Ativo' : '✗ Inativo'}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-center">
                      <button
                        onClick={() => togglePropinaAtiva(propina.id, propina.ativo)}
                        className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
                          propina.ativo
                            ? 'bg-red-100 text-red-700 hover:bg-red-200'
                            : 'bg-green-100 text-green-700 hover:bg-green-200'
                        }`}
                      >
                        {propina.ativo ? (
                          <>
                            <IconeLigado />
                            Desativar
                          </>
                        ) : (
                          <>
                            <IconeDesligado />
                            Ativar
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Info Box */}
      <div className="card bg-primary-50 border-l-4 border-primary-500">
        <h3 className="font-semibold text-gray-800 mb-3">Como funciona:</h3>
        <ul className="space-y-2 text-sm text-gray-700">
          <li>✓ <strong>Ativo:</strong> Os alunos podem visualizar e pagar esta propina</li>
          <li>✓ <strong>Inativo:</strong> Esta propina não aparecerá para os alunos</li>
          <li>✓ Use os botões de alternância para ativar/desativar meses</li>
        </ul>
      </div>
    </div>
  );
}

export default AdminPropinas;
