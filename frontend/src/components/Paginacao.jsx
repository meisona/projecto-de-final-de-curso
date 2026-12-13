import { IconeAnterior, IconeSeguinte } from './Icones';

// Números de página com reticências: 1 … 4 5 [6] 7 8 … 20
const paginasVisiveis = (actual, total) => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const lista = [1];
  const inicio = Math.max(2, actual - 1);
  const fim = Math.min(total - 1, actual + 1);
  if (inicio > 2) lista.push('…i');
  for (let i = inicio; i <= fim; i++) lista.push(i);
  if (fim < total - 1) lista.push('…f');
  lista.push(total);
  return lista;
};

/**
 * Barra de paginação para tabelas e listas.
 *   <Paginacao pagina={2} porPagina={10} total={57} onPagina={setPagina} onPorPagina={setPorPagina} />
 * Mostra "A mostrar 11–20 de 57", linhas por página (opcional) e os números de página.
 */
function Paginacao({
  pagina,
  porPagina,
  total,
  onPagina,
  onPorPagina,
  opcoes = [10, 25, 50],
  carregando = false,
  className = ''
}) {
  const totalPaginas = Math.max(Math.ceil(total / porPagina), 1);
  if (total === 0) return null;

  const de = (pagina - 1) * porPagina + 1;
  const ate = Math.min(pagina * porPagina, total);
  const ir = (p) => !carregando && p >= 1 && p <= totalPaginas && p !== pagina && onPagina(p);

  const botao = 'min-w-[2.25rem] h-9 px-2 inline-flex items-center justify-center rounded-lg text-sm transition-colors';

  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 sm:px-6 py-3 border-t border-gray-200 text-sm ${className}`}
    >
      <div className="flex items-center justify-between sm:justify-start gap-4 text-gray-600">
        <span className="tabular">
          A mostrar <strong className="text-gray-900">{de}–{ate}</strong> de <strong className="text-gray-900">{total}</strong>
        </span>
        {onPorPagina && (
          <label className="flex items-center gap-2">
            <span className="hidden md:inline">Linhas</span>
            <select
              value={porPagina}
              onChange={(e) => onPorPagina(Number(e.target.value))}
              className="h-9 rounded-lg border border-gray-300 bg-white px-2 text-sm focus:ring-2 focus:ring-primary-500 outline-none"
              aria-label="Linhas por página"
            >
              {opcoes.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {totalPaginas > 1 && (
        <nav className="flex items-center justify-between sm:justify-end gap-1" aria-label="Paginação">
          <button
            onClick={() => ir(pagina - 1)}
            disabled={pagina <= 1 || carregando}
            className={`${botao} border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40`}
            aria-label="Página anterior"
          >
            <IconeAnterior />
          </button>

          {/* Telemóvel: só "Página X de Y" */}
          <span className="sm:hidden text-gray-600 tabular">
            Página {pagina} de {totalPaginas}
          </span>

          <div className="hidden sm:flex items-center gap-1">
            {paginasVisiveis(pagina, totalPaginas).map((p) =>
              typeof p === 'string' ? (
                <span key={p} className="px-1 text-gray-400">
                  …
                </span>
              ) : (
                <button
                  key={p}
                  onClick={() => ir(p)}
                  aria-current={p === pagina ? 'page' : undefined}
                  className={`${botao} tabular ${
                    p === pagina ? 'bg-primary-600 text-white font-semibold' : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  {p}
                </button>
              )
            )}
          </div>

          <button
            onClick={() => ir(pagina + 1)}
            disabled={pagina >= totalPaginas || carregando}
            className={`${botao} border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40`}
            aria-label="Página seguinte"
          >
            <IconeSeguinte />
          </button>
        </nav>
      )}
    </div>
  );
}

export default Paginacao;
