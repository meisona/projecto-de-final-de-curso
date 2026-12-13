import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { IconePesquisar } from '../components/Icones';
import api from '../services/api';
import TabelaMovimentos from '../components/TabelaMovimentos';
import DetalheCarteira from '../components/DetalheCarteira';
import useRecibo from '../hooks/useRecibo';
import Paginacao from '../components/Paginacao';
import { formatCurrency, METODOS, CATEGORIAS } from '../utils/formato';

const FILTROS_VAZIOS = { q: '', tipo: '', categoria: '', metodo: '', data_inicio: '', data_fim: '' };
const POR_PAGINA = 10;

// Filtros vindos do endereço (ex.: clique numa notificação: ?q=LOT-…)
const filtrosDoEndereco = (params) => ({
  ...FILTROS_VAZIOS,
  ...Object.fromEntries(Object.keys(FILTROS_VAZIOS).map((k) => [k, params.get(k) || '']))
});

function TesourariaMovimentos() {
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState(() => filtrosDoEndereco(searchParams));
  const [filtros, setFiltros] = useState(() => filtrosDoEndereco(searchParams));
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(POR_PAGINA);
  const [resultado, setResultado] = useState({ dados: [], total: 0, totais: { creditos: 0, debitos: 0 } });
  const [loading, setLoading] = useState(true);
  const [alunoAberto, setAlunoAberto] = useState(null);
  const { descarregar, aDescarregar } = useRecibo({ tesouraria: true });

  // Se o endereço mudar (outra notificação), aplicar os novos filtros
  useEffect(() => {
    const novos = filtrosDoEndereco(searchParams);
    setForm(novos);
    setFiltros(novos);
    setPagina(1);
  }, [searchParams]);

  useEffect(() => {
    const params = new URLSearchParams({ page: pagina, limit: porPagina });
    Object.entries(filtros).forEach(([k, v]) => v && params.set(k, v));

    setLoading(true);
    api
      .get(`/tesouraria/movimentos?${params}`)
      .then((res) => setResultado(res.data))
      .catch(() => toast.error('Erro ao carregar movimentos'))
      .finally(() => setLoading(false));
  }, [filtros, pagina, porPagina]);

  const fecharDetalhe = useCallback(() => setAlunoAberto(null), []);

  const aplicar = (e) => {
    e.preventDefault();
    setPagina(1);
    setFiltros(form);
  };

  const limpar = () => {
    setForm(FILTROS_VAZIOS);
    setFiltros(FILTROS_VAZIOS);
    setPagina(1);
  };

  const campo = (nome) => ({
    value: form[nome],
    onChange: (e) => setForm((f) => ({ ...f, [nome]: e.target.value }))
  });

  const liquido = resultado.totais.creditos - resultado.totais.debitos;
  const selectCls = 'w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm focus:ring-2 focus:ring-primary-500 outline-none';

  return (
    <div className="space-y-6">
      <h1 className="page-title">Movimentos das Carteiras</h1>

      {/* Filtros */}
      <form onSubmit={aplicar} className="card grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
        <div className="md:col-span-3 lg:col-span-2">
          <label className="block text-xs font-medium text-gray-600 mb-1">Pesquisar</label>
          <div className="relative">
            <IconePesquisar className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              {...campo('q')}
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
              placeholder="Nome, matrícula ou referência"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Tipo</label>
          <select {...campo('tipo')} className={selectCls}>
            <option value="">Todos</option>
            <option value="credito">Carregamentos</option>
            <option value="debito">Propinas pagas</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Operação</label>
          <select {...campo('categoria')} className={selectCls}>
            <option value="">Todas</option>
            {Object.entries(CATEGORIAS).map(([id, nome]) => (
              <option key={id} value={id}>{nome}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Método</label>
          <select {...campo('metodo')} className={selectCls}>
            <option value="">Todos</option>
            {Object.entries(METODOS).map(([id, nome]) => (
              <option key={id} value={id}>{nome}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2 md:col-span-2 lg:col-span-1">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">De</label>
            <input type="date" {...campo('data_inicio')} className={selectCls} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Até</label>
            <input type="date" {...campo('data_fim')} className={selectCls} />
          </div>
        </div>
        <div className="flex gap-2 md:col-span-3 lg:col-span-6 justify-end">
          <button type="button" onClick={limpar} className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50">
            Limpar
          </button>
          <button type="submit" className="btn-primary text-sm">Filtrar</button>
        </div>
      </form>

      {/* Totais do filtro */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <div className="card">
          <p className="text-xs sm:text-sm text-gray-500">Carregamentos</p>
          <p className="text-sm sm:text-2xl font-bold tabular text-primary-700">{formatCurrency(resultado.totais.creditos)}</p>
          <p className="hidden sm:block text-xs text-gray-400 mt-1">Dinheiro que entrou nas carteiras</p>
        </div>
        <div className="card">
          <p className="text-xs sm:text-sm text-gray-500">Propinas pagas</p>
          <p className="text-sm sm:text-2xl font-bold tabular text-accent-600">{formatCurrency(resultado.totais.debitos)}</p>
          <p className="hidden sm:block text-xs text-gray-400 mt-1">Pago com o saldo das carteiras</p>
        </div>
        <div className="card">
          <p className="text-xs sm:text-sm text-gray-500">Ficou nas carteiras</p>
          <p className="text-sm sm:text-2xl font-bold tabular text-gray-800">{formatCurrency(liquido)}</p>
          <p className="hidden sm:block text-xs text-gray-400 mt-1">Carregado e ainda não gasto</p>
        </div>
      </div>

      {/* Tabela */}
      <div className="card p-0 overflow-hidden">
        <div className="px-6 py-4 border-b flex items-center justify-between">
          <span className="text-sm text-gray-600">{resultado.total} movimento(s)</span>
          {loading && <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary-500"></div>}
        </div>
        <TabelaMovimentos
          movimentos={resultado.dados}
          onAbrirAluno={setAlunoAberto}
          onRecibo={descarregar}
          aDescarregar={aDescarregar}
          vazio={loading ? 'A carregar…' : 'Nenhum movimento encontrado com estes filtros.'}
        />
        <Paginacao
          pagina={pagina}
          porPagina={porPagina}
          total={resultado.total}
          carregando={loading}
          onPagina={setPagina}
          onPorPagina={(n) => {
            setPorPagina(n);
            setPagina(1);
          }}
        />
      </div>

      <DetalheCarteira alunoId={alunoAberto} onFechar={fecharDetalhe} />
    </div>
  );
}

export default TesourariaMovimentos;
