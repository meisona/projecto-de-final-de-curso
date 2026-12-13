import { useState, useEffect, useMemo } from 'react';
import { IconeUtilizadores, IconeCurso, IconeAlerta, IconeCarteira, IconeActualizar, IconeAvancar, IconeCadeado, IconeDesbloquear } from '../components/Icones';
import { toast } from 'react-toastify';
import { Link } from 'react-router-dom';
import api from '../services/api';
import Indicador from '../components/Indicador';
import PropinasEmDivida from '../components/PropinasEmDivida';
import Grafico from '../components/GraficoLazy';
import { CORES, kz, kzCurto } from '../utils/graficos';

function AdminDashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [resumoCursos, setResumoCursos] = useState([]);
  const [actualizarDivida, setActualizarDivida] = useState(0);
  const [cursos, setCursos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [aplicandoMultas, setAplicandoMultas] = useState(false);
  const [bloqueados, setBloqueados] = useState([]);
  const [aDesbloquear, setADesbloquear] = useState(null);
  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [dashboardRes, resumoRes, cursosRes] = await Promise.all([
        api.get('/admin/dashboard'),
        api.get('/admin/resumo-cursos'),
        api.get('/cursos')
      ]);
      setDashboard(dashboardRes.data);
      api.get('/admin/usuarios-bloqueados').then((r) => setBloqueados(r.data)).catch(() => setBloqueados([]));
      setResumoCursos(resumoRes.data);
      setCursos(cursosRes.data);
    } catch (error) {
      console.error('Erro ao carregar dados:', error);
      toast.error('Erro ao carregar dados do dashboard');
    } finally {
      setLoading(false);
    }
  };

  const desbloquear = async (usuario) => {
    setADesbloquear(usuario.id);
    try {
      const res = await api.post(`/admin/usuarios/${usuario.id}/desbloquear`);
      toast.success(res.data.message);
      setBloqueados((lista) => lista.filter((u) => u.id !== usuario.id));
    } catch (error) {
      toast.error(error.response?.data?.message || 'Erro ao desbloquear a conta');
    } finally {
      setADesbloquear(null);
    }
  };

  const aplicarMultas = async () => {
    setAplicandoMultas(true);
    try {
      const response = await api.post('/admin/aplicar-multas');
      toast.success(response.data.message);
      fetchData();
      setActualizarDivida((n) => n + 1);
    } catch (error) {
      toast.error('Erro ao aplicar multas');
    } finally {
      setAplicandoMultas(false);
    }
  };

  const formatCurrency = (value) => {
    return Number(value || 0).toLocaleString('pt-AO', {
      style: 'currency',
      currency: 'AOA',
      minimumFractionDigits: 0
    });
  };

  const opcoesCursos = useMemo(
    () => ({
      legend: { top: 0, right: 0, icon: 'roundRect', itemWidth: 12, itemHeight: 12 },
      grid: { left: 4, right: 16, top: 36, bottom: 4, containLabel: true },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(62,117,62,0.06)' } }, valueFormatter: kz },
      xAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: CORES.grelha } },
        splitNumber: 4,
        axisLabel: { color: CORES.textoSuave, fontSize: 11, formatter: kzCurto, hideOverlap: true }
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: resumoCursos.map((c) => c.curso),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: CORES.eixo } },
        axisLabel: { color: CORES.texto, fontSize: 12, width: window.innerWidth < 640 ? 92 : 150, overflow: 'truncate' }
      },
      series: [
        {
          name: 'Recebido',
          type: 'bar',
          data: resumoCursos.map((c) => Number(c.valor_recebido || 0)),
          itemStyle: { color: CORES.serie1, borderRadius: [0, 4, 4, 0] },
          barMaxWidth: 12,
          barGap: '20%'
        },
        {
          name: 'Em dívida',
          type: 'bar',
          data: resumoCursos.map((c) => Number(c.valor_pendente || 0)),
          itemStyle: { color: CORES.serie2, borderRadius: [0, 4, 4, 0] },
          barMaxWidth: 12
        }
      ]
    }),
    [resumoCursos]
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Painel Administrativo</h1>
          <p className="page-subtitle">Visão geral de alunos, propinas e receitas por curso.</p>
        </div>
        <button onClick={aplicarMultas} disabled={aplicandoMultas} className="btn-secondary">
          <IconeActualizar className={aplicandoMultas ? 'animate-spin' : ''} />
          Aplicar Multas (15%)
        </button>
      </div>

      {/* Indicadores */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Indicador icone={IconeUtilizadores} tom="verde" titulo="Total de alunos" valor={dashboard?.totalAlunos || 0} />
        <Indicador icone={IconeCurso} tom="areia" titulo="Cursos activos" valor={dashboard?.totalCursos || 0} />
        <Indicador
          icone={IconeAlerta}
          tom="vermelho"
          titulo="Propinas em dívida"
          valor={dashboard?.propinasPendentes || 0}
          detalhe={formatCurrency(dashboard?.valorPendente)}
        />
        <Indicador
          icone={IconeCarteira}
          tom="laranja"
          titulo="Recebido este mês"
          valor={formatCurrency(dashboard?.valorRecebidoMes)}
        />
      </div>

      {/* Contas bloqueadas por 3 tentativas falhadas */}
      {bloqueados.length > 0 && (
        <div className="card border-red-200">
          <div className="flex items-start gap-3 mb-4">
            <span className="stat-icon w-9 h-9 text-lg bg-red-50 text-red-600"><IconeCadeado /></span>
            <div>
              <h2 className="section-title">Contas bloqueadas ({bloqueados.length})</h2>
              <p className="text-xs text-gray-500">
                Bloqueadas após 3 tentativas de login falhadas. O utilizador pode desbloquear sozinho em "Recuperar senha".
              </p>
            </div>
          </div>
          <ul className="divide-y">
            {bloqueados.map((u) => (
              <li key={u.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-gray-900">{u.nome}</p>
                  <p className="text-xs text-gray-500 break-all">
                    {u.email}
                    {u.numero_matricula ? ` · ${u.numero_matricula}` : ''} · bloqueada em{' '}
                    {new Date(u.bloqueado_em).toLocaleString('pt-AO', { dateStyle: 'short', timeStyle: 'short' })}
                  </p>
                </div>
                <button
                  onClick={() => desbloquear(u)}
                  disabled={aDesbloquear === u.id}
                  className="btn-outline text-sm py-1.5 self-start sm:self-auto"
                >
                  <IconeDesbloquear /> Desbloquear
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Receita por curso: gráfico + tabela */}
      <div className="card">
        <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
          <div>
            <h2 className="section-title">Recebido e em dívida por curso</h2>
            <p className="text-xs text-gray-500">Valores acumulados de todas as propinas</p>
          </div>
          <p className="text-sm text-gray-600">
            Total em dívida: <strong className="text-red-600 tabular">{formatCurrency(dashboard?.valorPendente)}</strong>
          </p>
        </div>

        {resumoCursos.length > 0 && (
          <Grafico
            opcoes={opcoesCursos}
            altura={Math.max(resumoCursos.length * 56, 220)}
            descricao="Gráfico de barras horizontais: valor recebido e valor em dívida por curso"
          />
        )}

        <div className="overflow-x-auto mt-4 -mx-4 sm:-mx-6">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-y">
              <tr className="text-gray-600">
                <th className="text-left py-3 px-4 sm:px-6 font-semibold">Curso</th>
                <th className="text-center py-3 px-3 font-semibold">Alunos</th>
                <th className="text-center py-3 px-3 font-semibold">Pendentes</th>
                <th className="text-center py-3 px-3 font-semibold">Atrasadas</th>
                <th className="text-right py-3 px-3 font-semibold">Em dívida</th>
                <th className="text-right py-3 px-4 sm:px-6 font-semibold">Recebido</th>
              </tr>
            </thead>
            <tbody>
              {resumoCursos.map((curso) => (
                <tr key={curso.id} className="border-b last:border-0 hover:bg-gray-50">
                  <td className="py-3 px-4 sm:px-6 font-medium text-gray-800 whitespace-nowrap">{curso.curso}</td>
                  <td className="py-3 px-3 text-center tabular">{curso.total_alunos || 0}</td>
                  <td className="py-3 px-3 text-center">
                    <span className="badge-warning">{curso.propinas_pendentes || 0}</span>
                  </td>
                  <td className="py-3 px-3 text-center">
                    <span className="badge-danger">{curso.propinas_atrasadas || 0}</span>
                  </td>
                  <td className="py-3 px-3 text-right font-semibold text-gray-800 tabular whitespace-nowrap">
                    {formatCurrency(curso.valor_pendente)}
                  </td>
                  <td className="py-3 px-4 sm:px-6 text-right font-semibold text-primary-700 tabular whitespace-nowrap">
                    {formatCurrency(curso.valor_recebido)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Atalhos */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link to="/admin/pagamentos" className="card group flex items-center gap-4 hover:border-primary-300 hover:shadow-card-hover transition-all">
          <span className="stat-icon bg-primary-50 text-primary-700"><IconeCarteira /></span>
          <div className="flex-1">
            <h3 className="font-semibold text-gray-900">Pagamentos</h3>
            <p className="text-sm text-gray-500">Relatório completo, filtros e exportação CSV</p>
          </div>
          <IconeAvancar className="text-gray-400 group-hover:text-primary-600 group-hover:translate-x-0.5 transition" />
        </Link>
        <Link to="/tesouraria" className="card group flex items-center gap-4 hover:border-primary-300 hover:shadow-card-hover transition-all">
          <span className="stat-icon bg-accent-50 text-accent-600"><IconeCurso /></span>
          <div className="flex-1">
            <h3 className="font-semibold text-gray-900">Tesouraria</h3>
            <p className="text-sm text-gray-500">Carteiras digitais, movimentos e recibos</p>
          </div>
          <IconeAvancar className="text-gray-400 group-hover:text-primary-600 group-hover:translate-x-0.5 transition" />
        </Link>
      </div>

      {/* Propinas pendentes e atrasadas */}
      <PropinasEmDivida cursos={cursos} actualizar={actualizarDivida} />
    </div>
  );
}

export default AdminDashboard;
