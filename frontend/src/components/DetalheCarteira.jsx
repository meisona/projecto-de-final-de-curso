import { useEffect, useState } from 'react';
import { IconeFechar, IconeDescarregar, IconeRecibo } from './Icones';
import { toast } from 'react-toastify';
import api from '../services/api';
import TabelaMovimentos from './TabelaMovimentos';
import useRecibo from '../hooks/useRecibo';
import usePaginacao from '../hooks/usePaginacao';
import Paginacao from './Paginacao';
import { formatCurrency, formatDate, formatDateTime, METODOS, MESES, PERIODOS } from '../utils/formato';

/** Painel lateral com a carteira e o extracto de um aluno (tesouraria). */
function DetalheCarteira({ alunoId, onFechar }) {
  const [dados, setDados] = useState(null);
  const [selecionados, setSelecionados] = useState([]);
  const { descarregar, aDescarregar } = useRecibo({ tesouraria: true });
  const pagPagamentos = usePaginacao(dados?.pagamentos, 5);
  const pagExtracto = usePaginacao(dados?.movimentos, 10);
  const { setPagina: setPaginaPagamentos } = pagPagamentos;
  const { setPagina: setPaginaExtracto } = pagExtracto;

  // Outro aluno: voltar à primeira página
  useEffect(() => {
    setPaginaPagamentos(1);
    setPaginaExtracto(1);
  }, [alunoId, setPaginaPagamentos, setPaginaExtracto]);

  useEffect(() => {
    if (!alunoId) return;
    setDados(null);
    setSelecionados([]);
    api
      .get(`/tesouraria/carteiras/${alunoId}`)
      .then((res) => setDados(res.data))
      .catch(() => {
        toast.error('Erro ao carregar a carteira do aluno');
        onFechar();
      });
  }, [alunoId, onFechar]);

  useEffect(() => {
    const fecharComEsc = (e) => e.key === 'Escape' && onFechar();
    window.addEventListener('keydown', fecharComEsc);
    return () => window.removeEventListener('keydown', fecharComEsc);
  }, [onFechar]);

  if (!alunoId) return null;

  const pagamentos = dados?.pagamentos || [];
  const todos = pagamentos.length > 0 && selecionados.length === pagamentos.length;
  const alternar = (id) =>
    setSelecionados((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
  const totalSelecionado = pagamentos
    .filter((p) => selecionados.includes(p.id))
    .reduce((s, p) => s + Number(p.valor), 0);

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black bg-opacity-40" onClick={onFechar} />
      <aside className="relative w-full max-w-4xl h-full bg-gray-100 overflow-y-auto shadow-2xl">
        <div className="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between z-10">
          <h2 className="text-lg font-bold text-gray-800">Carteira do aluno</h2>
          <button onClick={onFechar} className="p-2 rounded-lg hover:bg-gray-100" aria-label="Fechar">
            <IconeFechar size={20} />
          </button>
        </div>

        {!dados ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-500"></div>
          </div>
        ) : (
          <div className="p-6 space-y-4">
            <div className="card">
              <p className="text-xl font-bold text-gray-800">{dados.aluno_nome}</p>
              <p className="text-sm text-gray-500">
                {dados.numero_matricula} · {dados.curso_nome || 'Sem curso'}{dados.periodo ? ` (${PERIODOS[dados.periodo]})` : ''} · {dados.email}
              </p>
              {dados.carteira_criada_em && (
                <p className="text-xs text-gray-400 mt-1">Carteira criada em {formatDate(dados.carteira_criada_em)}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="card">
                <p className="text-sm text-gray-500">Saldo</p>
                <p className="text-2xl font-bold text-primary-600">{formatCurrency(dados.saldo)}</p>
              </div>
              <div className="card">
                <p className="text-sm text-gray-500">Propinas em dívida</p>
                <p className={`text-2xl font-bold ${dados.divida.total > 0 ? 'text-red-600' : 'text-green-600'}`}>
                  {formatCurrency(dados.divida.total)}
                </p>
                <p className="text-xs text-gray-500">{dados.divida.quantidade} propina(s)</p>
              </div>
            </div>

            {/* Pagamentos e recibos (2ª via) */}
            <div className="card p-0 overflow-hidden">
              <div className="px-4 py-3 border-b flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <span className="font-semibold text-gray-800">Pagamentos e recibos ({pagamentos.length})</span>
                {selecionados.length > 0 && (
                  <button
                    onClick={() => descarregar(selecionados, 'agrupado')}
                    disabled={aDescarregar === 'agrupado'}
                    className="btn-primary text-sm flex items-center gap-2 disabled:opacity-50"
                  >
                    {aDescarregar === 'agrupado' ? (
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                    ) : (
                      <IconeDescarregar />
                    )}
                    {selecionados.length === 1
                      ? 'Recibo'
                      : `Recibo único (${selecionados.length}) · ${formatCurrency(totalSelecionado)}`}
                  </button>
                )}
              </div>
              {pagamentos.length === 0 ? (
                <div className="text-center py-8 text-gray-500 text-sm">Sem pagamentos confirmados.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b">
                      <tr className="text-left text-gray-600">
                        <th className="py-3 px-4 w-10">
                          <input
                            type="checkbox"
                            className="w-4 h-4 accent-primary-500"
                            checked={todos}
                            onChange={() => setSelecionados(todos ? [] : pagamentos.map((p) => p.id))}
                            title="Seleccionar todos"
                          />
                        </th>
                        <th className="py-3 px-2 font-semibold">Propina</th>
                        <th className="py-3 px-2 font-semibold">Pago em</th>
                        <th className="py-3 px-2 font-semibold">Método</th>
                        <th className="py-3 px-2 font-semibold text-right">Valor</th>
                        <th className="py-3 px-2"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagPagamentos.itens.map((p) => (
                        <tr key={p.id} className={`border-b ${selecionados.includes(p.id) ? 'bg-primary-50' : 'hover:bg-gray-50'}`}>
                          <td className="py-3 px-4">
                            <input
                              type="checkbox"
                              className="w-4 h-4 accent-primary-500"
                              checked={selecionados.includes(p.id)}
                              onChange={() => alternar(p.id)}
                            />
                          </td>
                          <td className="py-3 px-2">
                            <span className="block text-gray-800">{MESES[p.mes - 1]} {p.ano_letivo}</span>
                            <span className="text-xs text-gray-500 font-mono">{p.referencia}</span>
                          </td>
                          <td className="py-3 px-2 text-gray-600 whitespace-nowrap">{formatDateTime(p.data_pagamento)}</td>
                          <td className="py-3 px-2 text-gray-600">{METODOS[p.metodo_pagamento] || p.metodo_pagamento}</td>
                          <td className="py-3 px-2 text-right font-semibold whitespace-nowrap">{formatCurrency(p.valor)}</td>
                          <td className="py-3 px-2 text-right">
                            <button
                              onClick={() => descarregar(p.id)}
                              disabled={aDescarregar === p.id}
                              title="Descarregar recibo (2ª via)"
                              className="p-2 rounded-lg text-primary-500 hover:bg-primary-50 disabled:opacity-40"
                            >
                              {aDescarregar === p.id ? (
                                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary-500"></div>
                              ) : (
                                <IconeRecibo size={16} />
                              )}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <Paginacao {...pagPagamentos.props} onPorPagina={undefined} />
            </div>

            <div className="card p-0 overflow-hidden">
              <div className="px-4 py-3 border-b font-semibold text-gray-800">
                Extracto ({dados.movimentos.length}{dados.movimentos.length === 200 ? '+ — últimos 200' : ''})
              </div>
              <TabelaMovimentos
                movimentos={pagExtracto.itens}
                mostrarAluno={false}
                onRecibo={descarregar}
                aDescarregar={aDescarregar}
                vazio="Este aluno ainda não tem movimentos."
              />
              <Paginacao {...pagExtracto.props} />
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

export default DetalheCarteira;
