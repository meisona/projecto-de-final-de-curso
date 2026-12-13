import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams, useLocation, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { IconeVoltar, IconeVisto, IconeCarteira, IconeAlerta, IconeAdicionar, IconeDescarregar } from '../components/Icones';
import api from '../services/api';
import useRecibo from '../hooks/useRecibo';
import { formatCurrency, formatDateTime, MESES } from '../utils/formato';

/**
 * Pagamento de propinas com a carteira digital.
 *  - /pagamento/:id         → uma propina
 *  - /pagamento?ids=1,2,3   → várias propinas de uma vez
 */
function Pagamento() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const idsPedidos = useMemo(() => {
    const lista = id ? [id] : (searchParams.get('ids') || '').split(',');
    return [...new Set(lista.map((v) => parseInt(v, 10)).filter((v) => v > 0))];
  }, [id, searchParams]);

  const [propinas, setPropinas] = useState([]);
  const [saldo, setSaldo] = useState(0);
  const [loading, setLoading] = useState(true);
  const [processando, setProcessando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const { descarregar, aDescarregar } = useRecibo();

  useEffect(() => {
    const fetchDados = async () => {
      try {
        const [propinasRes, carteiraRes] = await Promise.all([
          api.get('/pagamentos/minhas-propinas'),
          api.get('/carteira')
        ]);
        setPropinas(propinasRes.data.filter((p) => idsPedidos.includes(p.id)));
        setSaldo(carteiraRes.data.saldo);
      } catch (error) {
        toast.error('Erro ao carregar dados');
      } finally {
        setLoading(false);
      }
    };
    fetchDados();
  }, [idsPedidos]);

  const aPagar = propinas.filter((p) => p.status !== 'pago');
  const jaPagas = propinas.filter((p) => p.status === 'pago');
  const total = aPagar.reduce((soma, p) => soma + Number(p.valor_total || p.valor), 0);
  const emFalta = Math.max(Math.round((total - saldo) * 100) / 100, 0);
  const saldoSuficiente = emFalta === 0;

  const irCarregar = () => {
    const voltar = location.pathname + location.search;
    navigate(`/carteira?valor=${Math.ceil(emFalta)}&voltar=${encodeURIComponent(voltar)}`);
  };

  const handlePagar = async () => {
    setProcessando(true);
    try {
      const res = await api.post('/carteira/pagar', { propina_ids: aPagar.map((p) => p.id) });
      setResultado(res.data);
      setSaldo(res.data.saldo_atual);
      toast.success(res.data.message);
    } catch (error) {
      const dados = error.response?.data;
      if (dados?.codigo === 'SALDO_INSUFICIENTE') setSaldo(dados.saldo);
      toast.error(dados?.message || 'Erro ao processar pagamento');
    } finally {
      setProcessando(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
      </div>
    );
  }

  const Voltar = () => (
    <button
      onClick={() => navigate('/propinas')}
      className="flex items-center gap-2 text-gray-600 hover:text-gray-800"
    >
      <IconeVoltar />
      Voltar
    </button>
  );

  // ----------------------------------------------------------------- Sucesso
  if (resultado) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="card text-center py-10 bg-gradient-to-br from-green-50 to-green-100">
          <div className="w-20 h-20 bg-green-500 rounded-full flex items-center justify-center mx-auto mb-5 shadow-lg">
            <IconeVisto className="text-4xl text-white" />
          </div>
          <h2 className="text-3xl font-bold text-green-700 mb-2">Pagamento realizado!</h2>
          <p className="text-gray-700">{resultado.message}</p>
        </div>

        <div className="card">
          <h2 className="text-lg font-bold text-gray-800 mb-4">Detalhes</h2>
          <ul className="divide-y">
            {resultado.pagamentos.map((p) => (
              <li key={p.pagamento_id} className="py-3 flex justify-between gap-4">
                <div>
                  <p className="font-medium text-gray-800">
                    {MESES[p.mes - 1]} {p.ano_letivo}
                  </p>
                  <p className="text-xs text-gray-500">Ref: {p.referencia}</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="font-semibold text-gray-800">{formatCurrency(p.total)}</p>
                    {p.multa > 0 && (
                      <p className="text-xs text-red-600">inclui multa {formatCurrency(p.multa)}</p>
                    )}
                  </div>
                  <button
                    onClick={() => descarregar(p.pagamento_id)}
                    disabled={aDescarregar === p.pagamento_id}
                    title="Descarregar recibo (PDF)"
                    className="flex items-center gap-1 px-3 py-2 text-sm font-medium text-primary-500 border border-primary-200 hover:bg-primary-50 rounded-lg disabled:opacity-50"
                  >
                    {aDescarregar === p.pagamento_id ? (
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary-500"></div>
                    ) : (
                      <IconeDescarregar size={16} />
                    )}
                    Recibo
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4 pt-4 border-t-2 space-y-2">
            <div className="flex justify-between">
              <span className="text-gray-600">Total debitado</span>
              <span className="text-2xl font-bold text-green-600">{formatCurrency(resultado.total_debitado)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Saldo restante na carteira</span>
              <span className="font-semibold text-gray-800">{formatCurrency(resultado.saldo_atual)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Lote</span>
              <span className="font-mono text-gray-800">{resultado.lote}</span>
            </div>
          </div>
        </div>

        {resultado.pagamentos.length > 1 && (
          <button
            onClick={() => descarregar(resultado.pagamentos.map((p) => p.pagamento_id), 'agrupado')}
            disabled={aDescarregar === 'agrupado'}
            className="w-full btn-primary py-3 flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {aDescarregar === 'agrupado' ? (
              <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
            ) : (
              <IconeDescarregar />
            )}
            Descarregar recibo único ({resultado.pagamentos.length} propinas)
          </button>
        )}

        <div className="flex gap-4">
          <button
            onClick={() => navigate('/historico')}
            className="flex-1 py-3 border border-gray-300 rounded-lg font-medium hover:bg-gray-50"
          >
            Ver histórico
          </button>
          <button onClick={() => navigate('/propinas')} className="flex-1 btn-primary py-3">
            Voltar para propinas
          </button>
        </div>
      </div>
    );
  }

  // ----------------------------------------------------- Nada para pagar
  if (aPagar.length === 0) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <Voltar />
        <div className="card bg-green-50 border-2 border-green-200 text-center py-12">
          <div className="w-20 h-20 bg-green-500 rounded-full flex items-center justify-center mx-auto mb-5">
            <IconeVisto className="text-4xl text-white" />
          </div>
          <h2 className="text-2xl font-bold text-green-700 mb-2">
            {jaPagas.length > 0 ? 'Propina já paga' : 'Nenhuma propina seleccionada'}
          </h2>
          {jaPagas.map((p) => (
            <p key={p.id} className="text-gray-600">
              {MESES[p.mes - 1]} {p.ano_letivo} — paga em {formatDateTime(p.data_pagamento)}
            </p>
          ))}
        </div>
        <button onClick={() => navigate('/propinas')} className="w-full btn-primary py-3">
          Ver minhas propinas
        </button>
      </div>
    );
  }

  // ----------------------------------------------------- Confirmação
  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <Voltar />

      <div className="card">
        <h2 className="text-xl font-bold text-gray-800 mb-4">
          {aPagar.length === 1
            ? `Pagamento de Propina — ${MESES[aPagar[0].mes - 1]} ${aPagar[0].ano_letivo}`
            : `Pagamento de ${aPagar.length} propinas`}
        </h2>

        <ul className="divide-y">
          {aPagar.map((p) => (
            <li key={p.id} className="py-3 flex justify-between gap-4">
              <div>
                <p className="font-medium text-gray-800">
                  {MESES[p.mes - 1]} {p.ano_letivo}
                </p>
                <p className="text-xs text-gray-500">
                  Vence em {new Date(p.data_vencimento).toLocaleDateString('pt-AO')}
                  {p.status === 'atrasado' && <span className="text-red-600 font-medium"> · Atrasada</span>}
                </p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-gray-800">{formatCurrency(p.valor_total || p.valor)}</p>
                {p.tem_multa && p.multa > 0 ? (
                  <p className="text-xs text-red-600">
                    {formatCurrency(p.valor)} + multa {formatCurrency(p.multa)}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ul>

        {jaPagas.length > 0 && (
          <p className="text-xs text-gray-500 mt-2">
            {jaPagas.length} propina(s) da selecção já estava(m) paga(s) e foi(foram) ignorada(s).
          </p>
        )}

        <div className="mt-4 p-4 rounded-lg bg-primary-50 border-2 border-primary-100 flex justify-between items-center">
          <span className="font-semibold text-primary-600">Total a pagar</span>
          <span className="text-2xl font-bold text-primary-600">{formatCurrency(total)}</span>
        </div>
      </div>

      {/* Carteira */}
      <div className="card">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-3 bg-primary-50 rounded-full">
            <IconeCarteira className="text-xl text-primary-500" />
          </div>
          <div>
            <p className="font-semibold text-gray-800">Carteira digital</p>
            <p className="text-sm text-gray-500">O valor é debitado do seu saldo</p>
          </div>
        </div>

        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-600">Saldo actual</span>
            <span className="font-semibold text-gray-800">{formatCurrency(saldo)}</span>
          </div>
          {saldoSuficiente && (
            <div className="flex justify-between">
              <span className="text-gray-600">Saldo após o pagamento</span>
              <span className="font-semibold text-gray-800">{formatCurrency(saldo - total)}</span>
            </div>
          )}
        </div>

        {!saldoSuficiente && (
          <div className="mt-4 p-4 bg-red-50 border-l-4 border-red-500 rounded">
            <p className="text-red-700 font-medium flex items-center gap-2">
              <IconeAlerta /> Saldo insuficiente
            </p>
            <p className="text-sm text-red-700 mt-1">
              Faltam <strong>{formatCurrency(emFalta)}</strong> para concluir este pagamento.
            </p>
            <button
              onClick={irCarregar}
              className="mt-3 btn-primary text-sm flex items-center gap-2"
            >
              <IconeAdicionar /> Carregar {formatCurrency(Math.ceil(emFalta))}
            </button>
          </div>
        )}
      </div>

      <div className="flex gap-4">
        <Link
          to="/propinas"
          className="flex-1 py-3 border border-gray-300 rounded-lg font-medium hover:bg-gray-50 text-center"
        >
          Cancelar
        </Link>
        <button
          onClick={handlePagar}
          disabled={processando || !saldoSuficiente}
          className="flex-1 btn-primary py-3 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {processando ? (
            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mx-auto"></div>
          ) : (
            `Pagar ${formatCurrency(total)} com a carteira`
          )}
        </button>
      </div>
    </div>
  );
}

export default Pagamento;
