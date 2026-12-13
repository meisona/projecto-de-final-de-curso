import { lazy, Suspense } from 'react';

// O ECharts só é descarregado quando uma página com gráficos é aberta
const Grafico = lazy(() => import('./Grafico'));

function GraficoLazy(props) {
  return (
    <Suspense
      fallback={<div className="w-full rounded-lg bg-gray-50 animate-pulse" style={{ height: props.altura || 280 }} />}
    >
      <Grafico {...props} />
    </Suspense>
  );
}

export default GraficoLazy;
