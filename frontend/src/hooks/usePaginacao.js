import { useEffect, useMemo, useState } from 'react';

/**
 * Paginação no browser, para listas que já estão todas carregadas.
 *
 *   const pag = usePaginacao(lista, 10);
 *   pag.itens.map(...)
 *   <Paginacao {...pag.props} />
 */
export default function usePaginacao(lista, porPaginaInicial = 10) {
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(porPaginaInicial);
  const total = lista?.length || 0;
  const totalPaginas = Math.max(Math.ceil(total / porPagina), 1);

  // Se a lista encolher (filtros, remoções), não ficar numa página vazia
  useEffect(() => {
    if (pagina > totalPaginas) setPagina(totalPaginas);
  }, [pagina, totalPaginas]);

  const itens = useMemo(
    () => (lista || []).slice((pagina - 1) * porPagina, pagina * porPagina),
    [lista, pagina, porPagina]
  );

  const mudarPorPagina = (n) => {
    setPorPagina(n);
    setPagina(1);
  };

  return {
    itens,
    pagina,
    setPagina,
    porPagina,
    total,
    totalPaginas,
    irParaInicio: () => setPagina(1),
    props: { pagina, porPagina, total, onPagina: setPagina, onPorPagina: mudarPorPagina }
  };
}
