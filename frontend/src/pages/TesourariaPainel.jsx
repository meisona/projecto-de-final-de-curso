import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  IconeCarteira, IconeEntrada, IconeSaida, IconeCalendario,
  IconeSucesso, IconeAviso, IconeActualizar, IconeGraficoBarras, IconeLista
} from '../components/Icones';
import api from '../services/api';
import TabelaMovimentos from '../components/TabelaMovimentos';
import DetalheCarteira from '../components/DetalheCarteira';
import Grafico from '../components/GraficoLazy';
import { CORES, kz, kzCurto } from '../utils/graficos';
import useRecibo from '../hooks/useRecibo';
import Indicador from '../components/Indicador';
import Paginacao from '../components/Paginacao';
import { formatCurrency, METODOS } from '../utils/formato';

const DIAS_GRAFICO = 14;

// Lista dos últimos N dias (inclui dias sem movimentos, a zero)
const preencherDias = (linhas, n) => {
  const mapa = Object.fromEntries(linhas.map((l) => [l.dia, l]));
  const hoje = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - (n - 1 - i));
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return {
      dia: iso,
      rotulo: d.toLocaleDateString('pt-AO', { day: '2-digit', month: '2-digit' }),
      semana: d.toLocaleDateString('pt-AO', { weekday: 'short' }),
      carregado: mapa[iso]?.carregado || 0,
      pago: mapa[iso]?.pago || 0
    };
  });
};

function TesourariaPainel() {
  const [resumo, setResumo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [aActualizar, setAActualizar] = useState(false);
  const [alunoAberto, setAlunoAberto] = useState(null);
  const [vista, setVista] = useState('grafico');
  const { descarregar, aDescarregar } = useRecibo({ tesouraria: true });

  // Movimentos recentes, paginados no servidor
  const [movs, setMovs] = useState({ dados: [], total: 0 });
  const [movPagina, setMovPagina] = useState(1);
  const [movPorPagina, setMovPorPagina] = useState(10);
  const [movACarregar, setMovACarregar] = useState(true);

  const carregarMovimentos = useCallback(async () => {
    setMovACarregar(true);
    try {
      const res = await api.get(`/tesouraria/movimentos?page=${movPagina}&limit=${movPorPagina}`);
      setMovs({ dados: res.data.dados, total: res.data.total });
    } catch {
      toast.error('Erro ao carregar os movimentos');
    } finally {
      setMovACarregar(false);
    }
  }, [movPagina, movPorPagina]);

  useEffect(() => {
    carregarMovimentos();
  }, [carregarMovimentos]);

  const carregar = useCallback(async () => {
    setAActualizar(true);
    try {
      const res = await api.get('/tesouraria/resumo');
      setResumo(res.data);
    } catch {
      toast.error('Erro ao carregar o painel da tesouraria');
    } finally {
      setLoading(false);
      setAActualizar(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const fecharDetalhe = useCallback(() => setAlunoAberto(null), []);

  const dias = useMemo(() => (resumo ? preencherDias(resumo.ultimos_dias, DIAS_GRAFICO) : []), [resumo]);

  const opcoesDias = useMemo(
    () => ({
      legend: { top: 0, right: 0, icon: 'roundRect', itemWidth: 12, itemHeight: 12, textStyle: { color: CORES.texto } },
      grid: { left: 4, right: 8, top: 40, bottom: 4, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(62,117,62,0.06)' } },
        valueFormatter: kz
      },
      xAxis: {
        type: 'category',
        data: dias.map((d) => d.rotulo),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: CORES.eixo } },
        axisLabel: { color: CORES.textoSuave, fontSize: 11, hideOverlap: true }
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: CORES.grelha } },
        axisLabel: { color: CORES.textoSuave, fontSize: 11, formatter: kzCurto }
      },
      series: [
        {
          name: 'Carregado',
          type: 'bar',
          data: dias.map((d) => d.carregado),
          itemStyle: { color: CORES.serie1, borderRadius: [4, 4, 0, 0] },
          barMaxWidth: 14,
          barGap: '15%'
        },
        {
          name: 'Pago em propinas',
          type: 'bar',
          data: dias.map((d) => d.pago),
          itemStyle: { color: CORES.serie2, borderRadius: [4, 4, 0, 0] },
          barMaxWidth: 14
        }
      ]
    }),
    [dias]
  );

  const metodos = resumo?.carregamentos_por_metodo || [];
  const opcoesMetodos = useMemo(
    () => ({
      // Nome e valor por cima de cada barra: legível em qualquer largura
      grid: { left: 0, right: 0, top: 22, bottom: 0 },
      tooltip: {
        trigger: 'item',
        formatter: (p) => {
          const m = metodos[p.dataIndex];
          return `${p.name}<br/><b>${kz(p.value)}</b><br/>${m.quantidade} carregamento(s)`;
        }
      },
      xAxis: { type: 'value', show: false, max: (v) => v.max },
      yAxis: { type: 'category', inverse: true, show: false, data: metodos.map((m) => METODOS[m.metodo] || m.metodo) },
      series: [
        {
          type: 'bar',
          data: metodos.map((m) => m.total),
          barWidth: 10,
          itemStyle: { color: CORES.serie1, borderRadius: 4 },
          showBackground: true,
          backgroundStyle: { color: '#f1f3ee', borderRadius: 4 },
          label: {
            show: true,
            position: [0, -17],
            color: CORES.texto,
            fontSize: 12,
            formatter: (p) => `${p.name}  {v|${kzCurto(p.value)} Kz}`,
            rich: { v: { color: CORES.textoSuave, fontSize: 12 } }
          }
        }
      ]
    }),
    [metodos]
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (!resumo) return null;

  const semMovimentosDias = dias.every((d) => !d.carregado && !d.pago);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Painel da Tesouraria</h1>
          <p className="page-subtitle">Saldos das carteiras, carregamentos e pagamentos de propinas.</p>
        </div>
        <button
          onClick={() => {
            carregar();
            carregarMovimentos();
          }}
          disabled={aActualizar}
          className="btn-outline"
        >
          <IconeActualizar className={aActualizar ? 'animate-spin' : ''} /> Actualizar
        </button>
      </div>

      {/* Conferência de saldos */}
      {resumo.carteiras_com_divergencia === 0 ? (
        <div className="flex items-start gap-3 rounded-xl border border-primary-200 bg-primary-50 px-4 py-3 text-sm text-primary-800">
          <IconeSucesso className="shrink-0 mt-0.5" />
          <span>
            <strong>Conferência OK.</strong> O saldo de todas as carteiras bate com o respectivo extracto.
          </span>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <IconeAviso className="shrink-0 mt-0.5" />
          <span>
            <strong>Atenção:</strong> {resumo.carteiras_com_divergencia} carteira(s) com saldo diferente da soma dos
            movimentos. Verifique a base de dados.
          </span>
        </div>
      )}

      {/* Indicadores */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Indicador
          icone={IconeCarteira}
          tom="verde"
          titulo="Saldo nas carteiras"
          valor={formatCurrency(resumo.carteiras.saldo_total)}
          detalhe={`${resumo.carteiras.com_saldo} de ${resumo.carteiras.total} com saldo`}
        />
        <Indicador
          icone={IconeEntrada}
          tom="verde"
          titulo="Carregado hoje"
          valor={formatCurrency(resumo.hoje.carregamentos.total)}
          detalhe={`${resumo.hoje.carregamentos.quantidade} carregamento(s)`}
        />
        <Indicador
          icone={IconeSaida}
          tom="laranja"
          titulo="Propinas pagas hoje"
          valor={formatCurrency(resumo.hoje.pagamentos.total)}
          detalhe={`${resumo.hoje.pagamentos.quantidade} propina(s)`}
        />
        <Indicador
          icone={IconeCalendario}
          tom="areia"
          titulo="Propinas pagas no mês"
          valor={formatCurrency(resumo.mes.pagamentos.total)}
          detalhe={`${formatCurrency(resumo.mes.carregamentos.total)} carregados`}
        />
      </div>

      {/* Gráficos */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="card xl:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
            <div>
              <h2 className="section-title">Entradas e pagamentos</h2>
              <p className="text-xs text-gray-500">Últimos {DIAS_GRAFICO} dias</p>
            </div>
            <div className="inline-flex rounded-lg border border-gray-200 p-0.5 text-xs" role="group" aria-label="Vista">
              <button
                onClick={() => setVista('grafico')}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md ${vista === 'grafico' ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
              >
                <IconeGraficoBarras /> Gráfico
              </button>
              <button
                onClick={() => setVista('tabela')}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md ${vista === 'tabela' ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
              >
                <IconeLista /> Tabela
              </button>
            </div>
          </div>

          {semMovimentosDias ? (
            <p className="text-sm text-gray-500 py-16 text-center">Sem movimentos nos últimos {DIAS_GRAFICO} dias.</p>
          ) : vista === 'grafico' ? (
            <Grafico
              opcoes={opcoesDias}
              altura={300}
              descricao={`Gráfico de barras: valor carregado e pago em propinas por dia, nos últimos ${DIAS_GRAFICO} dias`}
            />
          ) : (
            <div className="max-h-[300px] overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-white">
                  <tr className="text-left text-gray-500 border-b">
                    <th className="py-2 font-medium">Dia</th>
                    <th className="py-2 font-medium text-right">Carregado</th>
                    <th className="py-2 font-medium text-right">Pago em propinas</th>
                  </tr>
                </thead>
                <tbody>
                  {[...dias].reverse().map((d) => (
                    <tr key={d.dia} className="border-b last:border-0">
                      <td className="py-2 text-gray-700 capitalize">
                        {d.semana} {d.rotulo}
                      </td>
                      <td className="py-2 text-right tabular">{formatCurrency(d.carregado)}</td>
                      <td className="py-2 text-right tabular">{formatCurrency(d.pago)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <h2 className="section-title">Carregamentos por método</h2>
          <p className="text-xs text-gray-500 mb-2">Este mês</p>
          {metodos.length === 0 ? (
            <p className="text-sm text-gray-500 py-16 text-center">Sem carregamentos este mês.</p>
          ) : (
            <>
              <Grafico
                opcoes={opcoesMetodos}
                altura={metodos.length * 46 + 10}
                className="mt-3"
                descricao="Gráfico de barras horizontais: total carregado por método de pagamento este mês"
              />
              <p className="mt-4 pt-3 border-t text-xs text-gray-500 flex justify-between">
                <span>Total carregado no mês</span>
                <span className="font-semibold text-gray-800 tabular">{formatCurrency(resumo.mes.carregamentos.total)}</span>
              </p>
            </>
          )}
        </div>
      </div>

      {/* Últimos movimentos (paginados) */}
      <div className="card p-0 overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="section-title">Últimos movimentos</h2>
            {movACarregar && <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary-600"></div>}
          </div>
          <Link to="/tesouraria/movimentos" className="text-sm font-medium text-primary-700 hover:underline">
            Filtrar movimentos
          </Link>
        </div>
        <TabelaMovimentos
          movimentos={movs.dados}
          onAbrirAluno={setAlunoAberto}
          onRecibo={descarregar}
          aDescarregar={aDescarregar}
          vazio={movACarregar ? 'A carregar…' : 'Ainda não há movimentos nas carteiras.'}
        />
        <Paginacao
          pagina={movPagina}
          porPagina={movPorPagina}
          total={movs.total}
          carregando={movACarregar}
          onPagina={setMovPagina}
          onPorPagina={(n) => {
            setMovPorPagina(n);
            setMovPagina(1);
          }}
        />
      </div>

      <DetalheCarteira alunoId={alunoAberto} onFechar={fecharDetalhe} />
    </div>
  );
}

export default TesourariaPainel;
