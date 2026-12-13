import { useState, useEffect } from 'react';
import { IconeSucesso, IconeDescarregar } from '../components/Icones';
import api from '../services/api';
import useRecibo from '../hooks/useRecibo';
import usePaginacao from '../hooks/usePaginacao';
import Paginacao from '../components/Paginacao';

function Historico() {
  const [pagamentos, setPagamentos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selecionados, setSelecionados] = useState([]);
  const { descarregar, aDescarregar } = useRecibo();
  const pag = usePaginacao(pagamentos, 10);

  useEffect(() => {
    const fetchHistorico = async () => {
      try {
        const response = await api.get('/pagamentos/historico');
        setPagamentos(response.data);
      } catch (error) {
        console.error('Erro ao carregar histórico:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchHistorico();
  }, []);

  const formatCurrency = (value) => {
    return Number(value || 0).toLocaleString('pt-AO', {
      style: 'currency',
      currency: 'AOA',
      minimumFractionDigits: 0
    });
  };

  const getMeses = () => [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  // Selecção para recibo agrupado (só pagamentos confirmados)
  const confirmados = pagamentos.filter((p) => p.status === 'confirmado');
  const todosSelecionados = confirmados.length > 0 && selecionados.length === confirmados.length;
  const totalSelecionado = pagamentos
    .filter((p) => selecionados.includes(p.id))
    .reduce((soma, p) => soma + Number(p.valor), 0);

  const alternar = (id) =>
    setSelecionados((atual) => (atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]));

  const alternarTodos = () => setSelecionados(todosSelecionados ? [] : confirmados.map((p) => p.id));

  const getMetodoPagamento = (metodo) => {
    const metodos = {
      'multicaixa': 'Multicaixa Express',
      'transferencia': 'Transferência Bancária',
      'deposito': 'Depósito Bancário',
      'express': 'Pagamento Express',
      'carteira': 'Carteira Digital'
    };
    return metodos[metodo] || metodo;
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
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <h1 className="page-title">Histórico de Pagamentos</h1>
        {confirmados.length > 1 && (
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              className="w-4 h-4 accent-primary-500"
              checked={todosSelecionados}
              onChange={alternarTodos}
            />
            Seleccionar todos para um recibo único
          </label>
        )}
      </div>

      {pagamentos.length === 0 ? (
        <div className="card text-center py-12">
          <IconeSucesso className="mx-auto text-4xl text-gray-400 mb-4" />
          <p className="text-gray-500">Nenhum pagamento realizado ainda.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {pag.itens.map((pagamento) => (
            <div
              key={pagamento.id}
              className={`card hover:shadow-xl transition-shadow ${selecionados.includes(pagamento.id) ? 'ring-2 ring-primary-500' : ''}`}
            >
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="flex items-start gap-4">
                  {confirmados.length > 1 && (
                    <input
                      type="checkbox"
                      className="w-4 h-4 mt-4 accent-primary-500 disabled:opacity-30"
                      checked={selecionados.includes(pagamento.id)}
                      disabled={pagamento.status !== 'confirmado'}
                      onChange={() => alternar(pagamento.id)}
                      title="Incluir no recibo único"
                    />
                  )}
                  <div className="p-3 bg-green-100 rounded-full">
                    <IconeSucesso className="text-green-500 text-xl" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-800">
                      {pagamento.descricao}
                    </h3>
                    <p className="text-sm text-gray-500">
                      {getMeses()[pagamento.mes - 1]} {pagamento.ano_letivo}
                    </p>
                    <p className="text-sm text-gray-500 mt-1">
                      Método: {getMetodoPagamento(pagamento.metodo_pagamento)}
                    </p>
                    {pagamento.referencia && (
                      <p className="text-sm text-gray-500">
                        Ref: {pagamento.referencia}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-6">
                  <div className="text-right">
                    <p className="text-2xl font-bold text-green-500">
                      {formatCurrency(pagamento.valor)}
                    </p>
                    <p className="text-sm text-gray-500">
                      {new Date(pagamento.data_pagamento).toLocaleDateString('pt-AO', {
                        day: '2-digit',
                        month: 'long',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </p>
                  </div>
                  {pagamento.status === 'confirmado' ? (
                  <button
                    onClick={() => descarregar(pagamento.id)}
                    disabled={aDescarregar === pagamento.id}
                    title="Descarregar recibo (PDF)"
                    className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-primary-500 border border-primary-200 hover:bg-primary-50 rounded-lg transition-colors disabled:opacity-50"
                  >
                    {aDescarregar === pagamento.id ? (
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary-500"></div>
                    ) : (
                      <IconeDescarregar size={16} />
                    )}
                    Recibo
                  </button>
                  ) : (
                    <span className="px-3 py-2 text-xs font-medium text-yellow-700 bg-yellow-50 rounded-lg">
                      A aguardar confirmação
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
          {pag.total > pag.porPagina && (
            <div className="card p-0 overflow-hidden">
              <Paginacao {...pag.props} />
            </div>
          )}
        </div>
      )}

      {/* Barra do recibo agrupado */}
      {selecionados.length > 0 && (
        <div className="sticky bottom-4 z-10">
          <div className="card flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-2 border-primary-500">
            <div>
              <p className="text-sm text-gray-600">{selecionados.length} pagamento(s) seleccionado(s)</p>
              <p className="text-xl font-bold text-primary-600">{formatCurrency(totalSelecionado)}</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setSelecionados([])}
                className="px-4 py-2 border border-gray-300 rounded-lg font-medium hover:bg-gray-50"
              >
                Limpar
              </button>
              <button
                onClick={() => descarregar(selecionados, 'agrupado')}
                disabled={aDescarregar === 'agrupado'}
                className="btn-primary flex items-center gap-2 disabled:opacity-50"
              >
                {aDescarregar === 'agrupado' ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                ) : (
                  <IconeDescarregar />
                )}
                {selecionados.length === 1 ? 'Descarregar recibo' : 'Descarregar recibo único'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Resumo */}
      {pagamentos.length > 0 && (
        <div className="card bg-gradient-to-r from-primary-600 to-primary-800 text-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-primary-100">Total de Pagamentos Realizados</p>
              <p className="text-3xl font-bold mt-1">
                {formatCurrency(pagamentos.reduce((sum, p) => sum + Number(p.valor), 0))}
              </p>
            </div>
            <div className="text-right">
              <p className="text-primary-100">Quantidade</p>
              <p className="text-3xl font-bold mt-1">{pagamentos.length}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Historico;

