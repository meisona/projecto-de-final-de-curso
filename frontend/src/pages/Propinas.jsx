import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import usePaginacao from '../hooks/usePaginacao';
import Paginacao from '../components/Paginacao';
import { IconeCartao, IconeSucesso, IconeRelogio, IconeAlerta, IconeCalendario } from '../components/Icones';
import api from '../services/api';

function Propinas() {
  const [propinas, setPropinas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState('todas');
  const [mesSelecionado, setMesSelecionado] = useState(null);
  const [viewMode, setViewMode] = useState('grid'); // 'grid' ou 'lista'
  const [selecionadas, setSelecionadas] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchPropinas = async () => {
      try {
        const response = await api.get('/pagamentos/minhas-propinas');
        setPropinas(response.data);
      } catch (error) {
        console.error('Erro ao carregar propinas:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchPropinas();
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

  const getStatusIcon = (status) => {
    switch (status) {
      case 'pago':
        return <IconeSucesso className="text-green-500" />;
      case 'atrasado':
        return <IconeAlerta className="text-red-500" />;
      default:
        return <IconeRelogio className="text-yellow-500" />;
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'pago':
        return 'bg-green-100 text-green-600';
      case 'atrasado':
        return 'bg-red-100 text-red-600';
      default:
        return 'bg-yellow-100 text-yellow-600';
    }
  };

  const propinasFiltradas = propinas.filter(p => {
    if (mesSelecionado !== null) {
      return p.mes === mesSelecionado;
    }
    if (filtro === 'todas') return true;
    return p.status === filtro;
  });

  // Pagamento de várias propinas de uma vez (carteira digital)
  const podePagar = (p) => p.status !== 'pago' && Number(p.ativo) === 1;
  const emDivida = propinas.filter(podePagar);
  const pagaveisFiltradas = propinasFiltradas.filter(podePagar);
  // Lista completa: 12 por página; volta à primeira ao mudar o filtro
  const pagLista = usePaginacao(propinasFiltradas, 12);
  const { setPagina: setPaginaLista } = pagLista;
  useEffect(() => {
    setPaginaLista(1);
  }, [filtro, setPaginaLista]);
  const todasSelecionadas =
    pagaveisFiltradas.length > 0 && pagaveisFiltradas.every((p) => selecionadas.includes(p.id));
  const totalSelecionado = propinas
    .filter((p) => selecionadas.includes(p.id))
    .reduce((soma, p) => soma + Number(p.valor_total || p.valor), 0);

  const alternarSelecao = (id) =>
    setSelecionadas((atual) => (atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]));

  const alternarTodas = () =>
    setSelecionadas((atual) =>
      todasSelecionadas
        ? atual.filter((id) => !pagaveisFiltradas.some((p) => p.id === id))
        : [...new Set([...atual, ...pagaveisFiltradas.map((p) => p.id)])]
    );

  const pagarVarias = (ids) => navigate(`/pagamento?ids=${ids.join(',')}`);

  const propinasMes = (mes) => {
    return propinas.find(p => p.mes === mes && p.ativo === 1);
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pago':
        return 'bg-green-500';
      case 'atrasado':
        return 'bg-red-500';
      default:
        return 'bg-yellow-500';
    }
  };

  const getStatusBgColor = (status) => {
    switch (status) {
      case 'pago':
        return 'bg-green-50 border-green-200';
      case 'atrasado':
        return 'bg-red-50 border-red-200';
      default:
        return 'bg-yellow-50 border-yellow-200';
    }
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
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <h1 className="page-title">Minhas Propinas</h1>
        
        {/* Botões de Modo de Visualização */}
        <div className="flex gap-2 flex-wrap">
          {emDivida.length > 1 && (
            <button
              onClick={() => pagarVarias(emDivida.map((p) => p.id))}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-green-600 text-white hover:bg-green-700 transition-colors"
            >
              💰 Pagar todas em dívida ({emDivida.length})
            </button>
          )}
          <button
            onClick={() => {
              setViewMode('grid');
              setMesSelecionado(null);
              setFiltro('todas');
            }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              viewMode === 'grid'
                ? 'bg-primary-500 text-white'
                : 'bg-white text-gray-600 hover:bg-gray-100'
            }`}
          >
            📅 Selecionar Mês
          </button>
          <button
            onClick={() => {
              setViewMode('lista');
              setMesSelecionado(null);
            }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              viewMode === 'lista'
                ? 'bg-primary-500 text-white'
                : 'bg-white text-gray-600 hover:bg-gray-100'
            }`}
          >
            📋 Lista Completa
          </button>
        </div>
      </div>

      {/* VIEW 1: SELETOR DE MÊS (GRID) */}
      {viewMode === 'grid' && mesSelecionado === null && (
        <div className="space-y-6">
          <div className="card">
            <h2 className="text-lg font-semibold text-gray-800 mb-4 flex items-center gap-2">
              <IconeCalendario className="text-primary-500" />
              Selecione o Mês para Pagar
            </h2>
            
            {propinas.length === 0 && (
              <div className="bg-yellow-50 border border-yellow-200 p-4 rounded-lg mb-4">
                <p className="text-yellow-800">⚠️ Nenhuma propina encontrada. Por favor, contate o administrativo.</p>
              </div>
            )}
            
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {getMeses().map((mes, index) => {
                const propina = propinasMes(index + 1);
                const temPropina = propina !== undefined;
                
                return (
                  <button
                    key={index}
                    onClick={() => temPropina && setMesSelecionado(index + 1)}
                    disabled={!temPropina}
                    className={`p-4 rounded-lg border-2 transition-all transform hover:scale-105 ${
                      !temPropina
                        ? 'bg-gray-50 border-gray-200 text-gray-400 cursor-not-allowed'
                        : `${getStatusBgColor(propina.status)} border-current cursor-pointer`
                    }`}
                  >
                    <div className="flex flex-col items-center gap-2">
                      <span className="text-sm font-semibold">{mes}</span>
                      {temPropina && (
                        <div className="flex items-center gap-2">
                          <div className={`w-3 h-3 rounded-full ${getStatusColor(propina.status)}`}></div>
                          <span className="text-xs font-medium">
                            {propina.status === 'pago' && '✓ Pago'}
                            {propina.status === 'pendente' && '⏳ Pendente'}
                            {propina.status === 'atrasado' && '⚠️ Atrasado'}
                          </span>
                        </div>
                      )}
                      {temPropina && (
                        <span className="text-xs text-gray-600">
                          {propina.valor.toLocaleString('pt-AO', {
                            style: 'currency',
                            currency: 'AOA',
                            minimumFractionDigits: 0
                          })}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: DETALHE DO MÊS SELECIONADO */}
      {mesSelecionado !== null && (
        <div className="space-y-6">
          <div className="card bg-gradient-to-r from-primary-700 to-primary-900 text-white">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-2xl font-bold">{getMeses()[mesSelecionado - 1]}</h2>
                <p className="text-primary-100">Propina selecionada</p>
              </div>
              <button
                onClick={() => setMesSelecionado(null)}
                className="text-2xl hover:opacity-80"
              >
                ✕
              </button>
            </div>
          </div>

          {propinasFiltradas.length > 0 ? (
            <div className="card space-y-6">
              {propinasFiltradas.map((propina) => (
                <div key={propina.id} className={`p-6 rounded-lg border-2 ${getStatusBgColor(propina.status)}`}>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <div>
                      <p className="text-sm text-gray-600">Descrição</p>
                      <p className="font-semibold text-gray-800">{propina.descricao}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Vencimento</p>
                      <p className="font-semibold text-gray-800">
                        {new Date(propina.data_vencimento).toLocaleDateString('pt-AO')}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Valor Original</p>
                      <p className="font-semibold text-gray-800">
                        {propina.valor.toLocaleString('pt-AO', {
                          style: 'currency',
                          currency: 'AOA',
                          minimumFractionDigits: 0
                        })}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Status</p>
                      <div className="flex items-center gap-2 mt-1">
                        <div className={`w-3 h-3 rounded-full ${getStatusColor(propina.status)}`}></div>
                        <span className="font-semibold text-gray-800">
                          {propina.status.charAt(0).toUpperCase() + propina.status.slice(1)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {propina.tem_multa && propina.multa > 0 && (
                    <div className="mb-4 p-3 bg-red-100 border-l-4 border-red-500 rounded">
                      <p className="text-sm text-red-700">
                        <strong>⚠️ Multa por atraso (15%):</strong> {propina.multa.toLocaleString('pt-AO', {
                          style: 'currency',
                          currency: 'AOA',
                          minimumFractionDigits: 0
                        })}
                      </p>
                    </div>
                  )}

                  <div className="bg-primary-50 p-4 rounded-lg mb-4 border-l-4 border-primary-500">
                    <p className="text-sm text-gray-600">Total a Pagar</p>
                    <p className="text-3xl font-bold text-primary-600">
                      {(propina.valor_total || propina.valor).toLocaleString('pt-AO', {
                        style: 'currency',
                        currency: 'AOA',
                        minimumFractionDigits: 0
                      })}
                    </p>
                  </div>

                  <div className="flex gap-4">
                    <button
                      onClick={() => setMesSelecionado(null)}
                      className="flex-1 py-3 border border-gray-300 rounded-lg font-medium hover:bg-gray-50"
                    >
                      ← Voltar
                    </button>
                    {propina.status !== 'pago' && (
                      <Link
                        to={`/pagamento/${propina.id}`}
                        className="flex-1 btn-primary py-3 text-center"
                      >
                        💳 Pagar Este Mês
                      </Link>
                    )}
                    {propina.status === 'pago' && (
                      <button
                        disabled
                        className="flex-1 py-3 bg-green-500 text-white rounded-lg font-medium cursor-not-allowed"
                      >
                        ✓ Já Pago
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="card text-center py-12 text-gray-500">
              Nenhuma propina encontrada para este mês.
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: LISTA COMPLETA COM FILTROS */}
      {viewMode === 'lista' && (
        <div className="space-y-6">
          {/* Filtros */}
          <div className="flex gap-2 flex-wrap">
            {['todas', 'pendente', 'pago', 'atrasado'].map((f) => (
              <button
                key={f}
                onClick={() => setFiltro(f)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  filtro === f
                    ? 'bg-primary-500 text-white'
                    : 'bg-white text-gray-600 hover:bg-gray-100'
                }`}
              >
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>

      {/* Lista de Propinas */}
      <div className="card overflow-hidden p-0">
        {propinasFiltradas.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            <IconeCartao className="mx-auto text-4xl mb-2" />
            <p>Nenhuma propina encontrada.</p>
          </div>
        ) : (
          <>
          {/* Telemóvel: cartões */}
          <ul className="md:hidden divide-y">
            {pagLista.itens.map((propina) => (
              <li
                key={propina.id}
                className={`p-4 flex gap-3 ${selecionadas.includes(propina.id) ? 'bg-primary-50' : ''}`}
              >
                <div className="pt-1 w-5 shrink-0">
                  {podePagar(propina) && (
                    <input
                      type="checkbox"
                      className="w-5 h-5 accent-primary-600"
                      checked={selecionadas.includes(propina.id)}
                      onChange={() => alternarSelecao(propina.id)}
                      aria-label={`Seleccionar ${propina.descricao}`}
                    />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-900 truncate">
                        {getMeses()[propina.mes - 1]} {propina.ano_letivo}
                      </p>
                      <p className="text-xs text-gray-500">
                        Vence em {new Date(propina.data_vencimento).toLocaleDateString('pt-AO')}
                      </p>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${getStatusBadge(propina.status)}`}>
                      {propina.status.charAt(0).toUpperCase() + propina.status.slice(1)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-gray-900 tabular">{formatCurrency(propina.valor_total || propina.valor)}</p>
                      {propina.tem_multa && propina.multa > 0 && propina.status !== 'pago' ? (
                        <p className="text-xs text-red-600">inclui multa de 15%</p>
                      ) : null}
                    </div>
                    {propina.status !== 'pago' ? (
                      <Link to={`/pagamento/${propina.id}`} className="btn-primary text-sm py-1.5">
                        Pagar
                      </Link>
                    ) : (
                      <span className="text-xs text-primary-700 font-medium">
                        {propina.data_pagamento ? `Pago em ${new Date(propina.data_pagamento).toLocaleDateString('pt-AO')}` : 'Pago'}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {/* Tablet e desktop: tabela */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full [&_td]:whitespace-nowrap">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="py-4 pl-6 w-10">
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-primary-500"
                      checked={todasSelecionadas}
                      disabled={pagaveisFiltradas.length === 0}
                      onChange={alternarTodas}
                      title="Seleccionar todas as que pode pagar"
                    />
                  </th>
                  <th className="text-left py-4 px-6 font-semibold text-gray-600">Descrição</th>
                  <th className="text-left py-4 px-6 font-semibold text-gray-600">Mês/Ano</th>
                  <th className="text-left py-4 px-6 font-semibold text-gray-600">Vencimento</th>
                  <th className="text-left py-4 px-6 font-semibold text-gray-600">Valor</th>
                  <th className="text-left py-4 px-6 font-semibold text-gray-600">Status</th>
                  <th className="text-right py-4 px-6 font-semibold text-gray-600">Ação</th>
                </tr>
              </thead>
              <tbody>
                {pagLista.itens.map((propina) => (
                  <tr key={propina.id} className={`border-b hover:bg-gray-50 transition-colors ${selecionadas.includes(propina.id) ? 'bg-primary-50' : ''}`}>
                    <td className="py-4 pl-6">
                      {podePagar(propina) && (
                        <input
                          type="checkbox"
                          className="w-4 h-4 accent-primary-500"
                          checked={selecionadas.includes(propina.id)}
                          onChange={() => alternarSelecao(propina.id)}
                        />
                      )}
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        {getStatusIcon(propina.status)}
                        <span className="font-medium text-gray-800 whitespace-nowrap">{propina.descricao}</span>
                      </div>
                    </td>
                    <td className="py-4 px-6 text-gray-600">
                      {getMeses()[propina.mes - 1]} {propina.ano_letivo}
                    </td>
                    <td className="py-4 px-6 text-gray-600">
                      {new Date(propina.data_vencimento).toLocaleDateString('pt-AO')}
                    </td>
                    <td className="py-4 px-6 font-semibold text-gray-800">
                      {formatCurrency(propina.valor_total || propina.valor)}
                      {propina.tem_multa && propina.multa > 0 && propina.status !== 'pago' ? (
                        <span className="block text-xs font-normal text-red-600">inclui multa</span>
                      ) : null}
                    </td>
                    <td className="py-4 px-6">
                      <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusBadge(propina.status)}`}>
                        {propina.status.charAt(0).toUpperCase() + propina.status.slice(1)}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-right">
                      {propina.status !== 'pago' ? (
                        <Link
                          to={`/pagamento/${propina.id}`}
                          className="btn-primary text-sm"
                        >
                          Pagar Agora
                        </Link>
                      ) : (
                        <span className="text-green-500 text-sm font-medium">
                          {propina.data_pagamento ? `Pago em ${new Date(propina.data_pagamento).toLocaleDateString('pt-AO')}` : 'Pago'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Paginacao {...pagLista.props} opcoes={[12, 24, 48]} />
          </>
          )}
          </div>
          </div>
          )}

      {/* Barra de pagamento de várias propinas */}
      {selecionadas.length > 0 && (
        <div className="sticky bottom-4 z-10">
          <div className="card flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-2 border-primary-500">
            <div>
              <p className="text-sm text-gray-600">{selecionadas.length} propina(s) seleccionada(s)</p>
              <p className="text-xl font-bold text-primary-600">{formatCurrency(totalSelecionado)}</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setSelecionadas([])}
                className="px-4 py-2 border border-gray-300 rounded-lg font-medium hover:bg-gray-50"
              >
                Limpar
              </button>
              <button onClick={() => pagarVarias(selecionadas)} className="btn-primary">
                Pagar com a carteira
              </button>
            </div>
          </div>
        </div>
      )}
          </div>
          );
          }

          export default Propinas;

