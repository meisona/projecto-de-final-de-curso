import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  IconeCartao, IconeSucesso, IconeAlerta, IconeRelogio, IconeAdicionar, IconeAvancar, IconeCarteira
} from '../components/Icones';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import Indicador from '../components/Indicador';
import Grafico from '../components/GraficoLazy';
import { CORES } from '../utils/graficos';
import { formatCurrency, MESES } from '../utils/formato';

function Dashboard() {
  const { user } = useAuth();
  const [resumo, setResumo] = useState(null);
  const [propinas, setPropinas] = useState([]);
  const [saldo, setSaldo] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [resumoRes, propinasRes, carteiraRes] = await Promise.all([
          api.get('/pagamentos/resumo'),
          api.get('/pagamentos/minhas-propinas'),
          api.get('/carteira')
        ]);
        setResumo(resumoRes.data);
        setPropinas(propinasRes.data);
        setSaldo(carteiraRes.data.saldo);
      } catch (error) {
        console.error('Erro ao carregar dados:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const contagem = useMemo(
    () => ({
      pago: propinas.filter((p) => p.status === 'pago').length,
      pendente: propinas.filter((p) => p.status === 'pendente').length,
      atrasado: propinas.filter((p) => p.status === 'atrasado').length
    }),
    [propinas]
  );

  const estados = [
    { chave: 'pago', nome: 'Pagas', cor: CORES.pago },
    { chave: 'pendente', nome: 'Pendentes', cor: CORES.pendente },
    { chave: 'atrasado', nome: 'Atrasadas', cor: CORES.atrasado }
  ];

  const opcoesEstado = useMemo(
    () => ({
      tooltip: { trigger: 'item', formatter: (p) => `${p.name}: <b>${p.value}</b> (${p.percent}%)` },
      series: [
        {
          type: 'pie',
          radius: ['62%', '88%'],
          center: ['50%', '50%'],
          avoidLabelOverlap: true,
          padAngle: 2,
          itemStyle: { borderRadius: 4, borderColor: '#fff', borderWidth: 2 },
          label: { show: false },
          emphasis: { scale: true, scaleSize: 4 },
          data: estados
            .filter((e) => contagem[e.chave] > 0)
            .map((e) => ({ name: e.nome, value: contagem[e.chave], itemStyle: { color: e.cor } }))
        }
      ]
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [contagem]
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  const emDivida = propinas.filter((p) => p.status !== 'pago');
  const valorDivida = Number(resumo?.valor_em_divida || 0);
  const primeiroNome = (user?.nome || '').split(' ')[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Olá, {primeiroNome}</h1>
          <p className="page-subtitle">Resumo das suas propinas e da sua carteira digital.</p>
        </div>
        {emDivida.length > 0 && (
          <Link to="/propinas" className="btn-primary">
            <IconeCartao /> Pagar propinas
          </Link>
        )}
      </div>

      {/* Indicadores */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Indicador icone={IconeCartao} tom="cinza" titulo="Total de propinas" valor={propinas.length} />
        <Indicador icone={IconeSucesso} tom="verde" titulo="Pagas" valor={contagem.pago} />
        <Indicador
          icone={IconeRelogio}
          tom="areia"
          titulo="Por pagar"
          valor={emDivida.length}
          detalhe={contagem.atrasado > 0 ? `${contagem.atrasado} em atraso` : 'Nenhuma em atraso'}
        />
        <Indicador icone={IconeAlerta} tom="vermelho" titulo="Valor em dívida" valor={formatCurrency(valorDivida)} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
        {/* Carteira */}
        <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-primary-700 to-primary-900 p-6 text-white shadow-card">
          <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-white/5" aria-hidden="true" />
          <div className="relative flex items-center justify-between">
            <p className="text-sm text-primary-100">Saldo da carteira</p>
            <IconeCarteira className="text-2xl text-accent-300" />
          </div>
          <p className="relative mt-2 text-3xl font-bold tabular">{formatCurrency(saldo)}</p>
          {valorDivida > saldo && (
            <p className="relative mt-1 text-xs text-primary-100">
              Faltam {formatCurrency(valorDivida - saldo)} para cobrir a dívida
            </p>
          )}
          <div className="relative mt-6 flex flex-wrap gap-2">
            <Link to="/carteira" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-primary-800 hover:bg-primary-50">
              <IconeAdicionar /> Carregar
            </Link>
            <Link to="/carteira" className="inline-flex items-center gap-1.5 rounded-lg border border-white/30 px-3 py-2 text-sm font-semibold text-white hover:bg-white/10">
              Ver extracto
            </Link>
          </div>
        </div>

        {/* Estado das propinas */}
        <div className="card">
          <h2 className="section-title">Estado das propinas</h2>
          {propinas.length === 0 ? (
            <p className="py-10 text-center text-sm text-gray-500">Ainda não tem propinas.</p>
          ) : (
            <div className="mt-3 flex items-center gap-4">
              <div className="relative w-36 h-36 shrink-0">
                <Grafico
                  opcoes={opcoesEstado}
                  altura={144}
                  descricao={`Gráfico circular: ${contagem.pago} pagas, ${contagem.pendente} pendentes, ${contagem.atrasado} atrasadas`}
                />
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold text-gray-900">
                    {Math.round((contagem.pago / propinas.length) * 100)}%
                  </span>
                  <span className="text-[11px] text-gray-500">pagas</span>
                </div>
              </div>
              <ul className="space-y-2 text-sm flex-1">
                {estados.map((e) => (
                  <li key={e.chave} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-gray-700">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: e.cor }} />
                      {e.nome}
                    </span>
                    <span className="font-semibold text-gray-900 tabular">{contagem[e.chave]}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Total pago */}
        <div className="card flex flex-col justify-between md:col-span-2 xl:col-span-1">
          <div>
            <h2 className="section-title">Total pago</h2>
            <p className="text-xs text-gray-500">Soma de todas as propinas pagas</p>
          </div>
          <p className="mt-4 text-3xl font-bold text-primary-700 tabular">{formatCurrency(resumo?.valor_pago)}</p>
          <Link to="/historico" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary-700 hover:underline">
            Histórico e recibos <IconeAvancar />
          </Link>
        </div>
      </div>

      {/* Propinas por pagar */}
      <div className="card p-0 overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b">
          <h2 className="section-title">Propinas por pagar</h2>
          <Link to="/propinas" className="text-sm font-medium text-primary-700 hover:underline">
            Ver todas
          </Link>
        </div>

        {emDivida.length === 0 ? (
          <div className="text-center py-10 text-gray-500">
            <IconeSucesso className="mx-auto text-4xl text-primary-500 mb-2" />
            <p>Parabéns! Não tem propinas por pagar.</p>
          </div>
        ) : (
          <ul className="divide-y">
            {emDivida.slice(0, 5).map((propina) => (
              <li key={propina.id} className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-gray-900">
                    {MESES[propina.mes - 1]} {propina.ano_letivo}
                  </p>
                  <p className="text-xs text-gray-500">
                    Vence em {new Date(propina.data_vencimento).toLocaleDateString('pt-AO')}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <p className="font-semibold text-gray-900 tabular">
                      {formatCurrency(propina.valor_total || propina.valor)}
                    </p>
                    <span className={propina.status === 'atrasado' ? 'badge-danger' : 'badge-warning'}>
                      {propina.status === 'atrasado' ? 'Atrasada' : 'Pendente'}
                    </span>
                  </div>
                  <Link to={`/pagamento/${propina.id}`} className="btn-primary text-sm py-1.5 px-3">
                    Pagar
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default Dashboard;
