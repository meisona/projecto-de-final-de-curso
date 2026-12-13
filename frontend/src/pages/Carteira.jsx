import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { IconeAdicionar, IconeCarteira, IconeFechar, IconeAlerta, IconeTelemovel } from '../components/Icones';
import api from '../services/api';
import { formatCurrency, formatDateTime } from '../utils/formato';
import Grafico from '../components/GraficoLazy';
import Paginacao from '../components/Paginacao';
import { IconeMovimento } from '../components/IconeMovimento';
import { CORES, kz, kzCurto } from '../utils/graficos';


const VALORES_RAPIDOS = [5000, 10000, 25000, 50000];

// Telemóvel do Multicaixa Express: 9 algarismos começados por 9 (com ou sem +244)
const soDigitos = (t) => String(t || '').replace(/\D/g, '').replace(/^(00)?244(?=9\d{8}$)/, '');
const formatarTelemovel = (t) => {
  const d = soDigitos(t).slice(0, 9);
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6, 9)].filter(Boolean).join(' ');
};
const telemovelValido = (t) => /^9\d{8}$/.test(soDigitos(t));
const POR_PAGINA = 10;
const PONTOS_GRAFICO = 20;

function Carteira() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Vindo do ecrã de pagamento com saldo insuficiente: ?valor=XXXX&voltar=/pagamento?ids=...
  const valorSugerido = searchParams.get('valor');
  const voltar = searchParams.get('voltar');
  const voltarSeguro = voltar && voltar.startsWith('/pagamento') ? voltar : null;

  const [carteira, setCarteira] = useState(null);
  const [divida, setDivida] = useState(0);
  const [movimentos, setMovimentos] = useState([]);
  const [totalMovimentos, setTotalMovimentos] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [loading, setLoading] = useState(true);
  const [porPagina, setPorPagina] = useState(POR_PAGINA);
  const [aPaginar, setAPaginar] = useState(false);
  const [recentes, setRecentes] = useState([]); // para o gráfico do saldo

  const [mostrarCarregar, setMostrarCarregar] = useState(Boolean(valorSugerido));
  const [telefone, setTelefone] = useState('');
  const [telefoneTocado, setTelefoneTocado] = useState(false);
  const [valor, setValor] = useState(valorSugerido || '');
  const [processando, setProcessando] = useState(false);

  const carregarDados = useCallback(async () => {
    const [carteiraRes, recentesRes, resumoRes] = await Promise.all([
      api.get('/carteira'),
      api.get(`/carteira/movimentos?page=1&limit=${PONTOS_GRAFICO}`),
      api.get('/pagamentos/resumo')
    ]);
    setCarteira(carteiraRes.data);
    setRecentes(recentesRes.data.dados);
    setDivida(Number(resumoRes.data.valor_em_divida || 0));
  }, []);

  // Extracto paginado no servidor
  const carregarExtracto = useCallback(async () => {
    setAPaginar(true);
    try {
      const res = await api.get(`/carteira/movimentos?page=${pagina}&limit=${porPagina}`);
      setMovimentos(res.data.dados);
      setTotalMovimentos(res.data.total);
    } catch {
      toast.error('Erro ao carregar movimentos');
    } finally {
      setAPaginar(false);
    }
  }, [pagina, porPagina]);

  useEffect(() => {
    carregarExtracto();
  }, [carregarExtracto]);

  useEffect(() => {
    api
      .get('/alunos/perfil')
      .then((r) => {
        if (telemovelValido(r.data.telefone)) setTelefone((actual) => actual || formatarTelemovel(r.data.telefone));
      })
      .catch(() => { });
  }, []);

  useEffect(() => {
    carregarDados()
      .catch(() => toast.error('Erro ao carregar a carteira'))
      .finally(() => setLoading(false));
  }, [carregarDados]);

  const handleCarregar = async (e) => {
    e.preventDefault();
    const numero = Number(valor);
    const { carregamento_minimo: min, carregamento_maximo: max } = carteira.limites;

    if (!numero || numero < min || numero > max) {
      toast.error(`Indique um valor entre ${formatCurrency(min)} e ${formatCurrency(max)}`);
      return;
    }
    if (!telemovelValido(telefone)) {
      setTelefoneTocado(true);
      toast.error('Indique o número de telemóvel associado ao Multicaixa Express');
      return;
    }

    setProcessando(true);
    try {
      const res = await api.post('/carteira/carregar', {
        valor: numero,
        metodo: 'multicaixa',
        telefone: soDigitos(telefone)
      });
      toast.success(`Carteira carregada: ${formatCurrency(res.data.valor)} via Multicaixa Express`);
      setValor('');
      setMostrarCarregar(false);

      if (voltarSeguro) {
        navigate(voltarSeguro);
        return;
      }
      await carregarDados();
      if (pagina === 1) await carregarExtracto();
      else setPagina(1);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Erro ao carregar a carteira');
    } finally {
      setProcessando(false);
    }
  };

  // Evolução do saldo a partir dos movimentos carregados (mais antigo -> mais recente)
  const opcoesSaldo = useMemo(() => {
    const pontos = [...recentes].reverse();
    return {
      grid: { left: 4, right: 12, top: 12, bottom: 4, containLabel: true },
      tooltip: {
        trigger: 'axis',
        formatter: (ps) => {
          const m = pontos[ps[0].dataIndex];
          return `${formatDateTime(m.criado_em)}<br/>${m.descricao}<br/>Saldo: <b>${kz(m.saldo_posterior)}</b>`;
        }
      },
      xAxis: {
        type: 'category',
        data: pontos.map((m) => new Date(m.criado_em).toLocaleDateString('pt-AO', { day: '2-digit', month: '2-digit' })),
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
          name: 'Saldo',
          type: 'line',
          step: 'end',
          data: pontos.map((m) => Number(m.saldo_posterior)),
          symbol: 'circle',
          symbolSize: 8,
          lineStyle: { width: 2, color: CORES.serie1 },
          itemStyle: { color: CORES.serie1, borderColor: '#fff', borderWidth: 2 },
          areaStyle: { color: 'rgba(62,117,62,0.08)' }
        }
      ]
    };
  }, [recentes]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-12 h-12 border-b-2 rounded-full animate-spin border-primary-500"></div>
      </div>
    );
  }

  if (!carteira) return null;

  const emFalta = Math.max(divida - carteira.saldo, 0);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <h1 className="page-title">Minha Carteira</h1>

      {/* Saldo */}
      <div className="text-white card bg-gradient-to-r from-primary-700 to-primary-900">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-primary-100">Saldo disponível</p>
            <p className="mt-1 text-4xl font-bold">{formatCurrency(carteira.saldo)}</p>
            {divida > 0 && (
              <p className="mt-2 text-sm text-primary-100">
                Propinas em dívida: <strong>{formatCurrency(divida)}</strong>
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              onClick={() => setMostrarCarregar((v) => !v)}
              className="flex items-center justify-center gap-2 px-4 py-2 font-semibold bg-white rounded-lg text-primary-600 hover:bg-primary-50"
            >
              {mostrarCarregar ? <IconeFechar /> : <IconeAdicionar />}
              {mostrarCarregar ? 'Fechar' : 'Carregar carteira'}
            </button>
            {divida > 0 && carteira.saldo > 0 && (
              <Link
                to="/propinas"
                className="px-4 py-2 font-semibold text-center text-white border border-white rounded-lg hover:bg-white hover:bg-opacity-10"
              >
                Pagar propinas
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Evolução do saldo */}
      {recentes.length >= 2 && (
        <div className="card">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="section-title">Evolução do saldo</h2>
            <span className="text-xs text-gray-500">Últimos {recentes.length} movimentos</span>
          </div>
          <Grafico
            opcoes={opcoesSaldo}
            altura={200}
            className="mt-2"
            descricao="Gráfico de linha: evolução do saldo da carteira ao longo dos últimos movimentos"
          />
        </div>
      )}

      {/* Formulário de carregamento */}
      {mostrarCarregar && (
        <form onSubmit={handleCarregar} className="space-y-5 card">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-gray-800">Carregar carteira</h2>
            {voltarSeguro && (
              <span className="px-2 py-1 text-xs text-yellow-700 bg-yellow-100 rounded-full">
                Depois de carregar volta ao pagamento
              </span>
            )}
          </div>

          {/* Único método: Multicaixa Express */}
          <div className="flex items-center gap-3 p-3 border-2 rounded-xl border-primary-500 bg-primary-50">
            <span className="flex items-center justify-center text-xl bg-white w-11 h-11 rounded-xl text-primary-700 ring-1 ring-primary-200">
              <IconeTelemovel />
            </span>
            <span>
              <span className="block font-semibold text-gray-900">Multicaixa Express</span>
              <span className="block text-xs text-gray-600">Pagamento pelo telemóvel associado à sua conta Express</span>
            </span>
          </div>

          <div>
            <label htmlFor="telefone-express" className="block mb-2 text-sm font-medium text-gray-700">
              Telemóvel associado ao Multicaixa Express
            </label>
            <div className="relative">
              <span className="absolute text-sm font-medium text-gray-500 -translate-y-1/2 left-3 top-1/2">+244</span>
              <input
                id="telefone-express"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                value={telefone}
                onChange={(e) => setTelefone(formatarTelemovel(e.target.value))}
                onBlur={() => setTelefoneTocado(true)}
                aria-invalid={telefoneTocado && !telemovelValido(telefone)}
                className={`input-field pl-14 tracking-wider ${telefoneTocado && !telemovelValido(telefone) ? 'border-red-400 focus:ring-red-400' : ''
                  }`}
                placeholder="923 456 789"
                required
              />
            </div>
            {telefoneTocado && !telemovelValido(telefone) ? (
              <p className="mt-1 text-xs text-red-600" role="alert">
                Número inválido: 9 algarismos a começar por 9 (ex.: 923 456 789).
              </p>
            ) : (
              <p className="mt-1 text-xs text-gray-500">O pedido de pagamento é enviado para a app Multicaixa Express deste número.</p>
            )}
          </div>

          <div>
            <label className="block mb-2 text-sm font-medium text-gray-700">Valor (Kz)</label>
            <input
              type="number"
              min={carteira.limites.carregamento_minimo}
              max={carteira.limites.carregamento_maximo}
              step="0.01"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              className="input-field"
              placeholder="Ex: 45000"
              required
            />
            <div className="flex flex-wrap gap-2 mt-3">
              {emFalta > 0 && (
                <button
                  type="button"
                  onClick={() => setValor(String(Math.ceil(emFalta)))}
                  className="px-3 py-1 text-sm text-red-600 border border-red-200 rounded-full bg-red-50 hover:bg-red-100"
                >
                  Cobrir dívida: {formatCurrency(Math.ceil(emFalta))}
                </button>
              )}
              {VALORES_RAPIDOS.map((v) => (
                <button
                  type="button"
                  key={v}
                  onClick={() => setValor(String(v))}
                  className="px-3 py-1 text-sm text-gray-700 bg-gray-100 rounded-full hover:bg-gray-200"
                >
                  {formatCurrency(v)}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-gray-500">
              Mínimo {formatCurrency(carteira.limites.carregamento_minimo)} · máximo{' '}
              {formatCurrency(carteira.limites.carregamento_maximo)} por carregamento
            </p>
          </div>

          <div className="flex gap-2 p-3 text-sm text-gray-700 border-l-4 rounded bg-primary-50 border-primary-400">
            <IconeAlerta className="text-primary-500 mt-0.5 shrink-0" />
            <span>
              Modo de demonstração: num sistema real, confirmaria o pagamento na app Multicaixa Express. Aqui o carregamento é
              confirmado de imediato, sem ligação a um banco real.
            </span>
          </div>

          <button
            type="submit"
            disabled={processando || !valor || !telemovelValido(telefone)}
            className="w-full py-3 btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {processando ? (
              <div className="w-5 h-5 mx-auto border-b-2 border-white rounded-full animate-spin"></div>
            ) : (
              `Carregar ${valor ? formatCurrency(valor) : ''} via Multicaixa Express`
            )}
          </button>
        </form>
      )}

      {/* Extracto */}
      <div className="p-0 overflow-hidden card">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="text-lg font-semibold text-gray-800">Extracto</h2>
          <span className="text-sm text-gray-500">{totalMovimentos} movimento(s)</span>
        </div>

        {movimentos.length === 0 ? (
          <div className="py-12 text-center text-gray-500">
            <IconeCarteira className="mx-auto mb-2 text-4xl" />
            <p>Ainda não tem movimentos. Carregue a carteira para começar.</p>
          </div>
        ) : (
          <ul className="divide-y">
            {movimentos.map((m) => {
              const credito = m.tipo === 'credito';
              return (
                <li key={m.id} className="flex items-center justify-between gap-4 px-6 py-4">
                  <div className="flex items-center min-w-0 gap-3">
                    <IconeMovimento movimento={m} grande />
                    <div className="min-w-0">
                      <p className="font-medium text-gray-800 truncate">{m.descricao}</p>
                      <p className="text-xs text-gray-500">
                        {formatDateTime(m.criado_em)} · Ref: {m.referencia}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`font-bold ${credito ? 'text-green-600' : 'text-red-600'}`}>
                      {credito ? '+' : '−'} {formatCurrency(m.valor)}
                    </p>
                    <p className="text-xs text-gray-500">Saldo: {formatCurrency(m.saldo_posterior)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <Paginacao
          pagina={pagina}
          porPagina={porPagina}
          total={totalMovimentos}
          carregando={aPaginar}
          onPagina={setPagina}
          onPorPagina={(n) => {
            setPorPagina(n);
            setPagina(1);
          }}
        />
      </div>
    </div>
  );
}

export default Carteira;
