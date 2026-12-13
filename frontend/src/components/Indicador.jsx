/**
 * Cartão de indicador (KPI): título, ícone, valor e detalhe.
 * tom: verde | laranja | areia | vermelho | cinza
 */
function Indicador({ icone: Icone, tom, titulo, valor, detalhe }) {
  const tons = {
    verde: 'bg-primary-50 text-primary-700',
    laranja: 'bg-accent-50 text-accent-600',
    areia: 'bg-sand-100 text-amber-700',
    vermelho: 'bg-red-50 text-red-600',
    cinza: 'bg-gray-100 text-gray-700'
  };
  return (
    <div className="card flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 text-xs sm:text-sm font-medium text-gray-500 [overflow-wrap:anywhere]">{titulo}</p>
        <span className={`stat-icon shrink-0 w-9 h-9 text-lg ${tons[tom]}`}>
          <Icone />
        </span>
      </div>
      <div>
        <p className="text-lg sm:text-2xl font-bold text-gray-900 tabular leading-tight">{valor}</p>
        {detalhe && <p className="text-xs text-gray-500 mt-1">{detalhe}</p>}
      </div>
    </div>
  );
}

export default Indicador;
