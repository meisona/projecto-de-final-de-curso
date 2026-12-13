import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { CORES } from '../utils/graficos';

echarts.use([BarChart, LineChart, PieChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);

// Base comum: tipografia, tooltip e eixos discretos
const BASE = {
  textStyle: { fontFamily: 'Inter, Segoe UI, Roboto, Arial, sans-serif', color: CORES.texto },
  animationDuration: 500,
  tooltip: {
    backgroundColor: '#ffffff',
    borderColor: '#e5e7eb',
    borderWidth: 1,
    padding: [8, 12],
    textStyle: { color: CORES.texto, fontSize: 12 },
    extraCssText: 'box-shadow: 0 4px 12px rgba(0,0,0,.08); border-radius: 8px;'
  }
};

/**
 * Gráfico ECharts que se ajusta ao tamanho do contentor (responsivo).
 *   <Grafico opcoes={{...}} altura={280} />
 */
function Grafico({ opcoes, altura = 280, className = '', descricao }) {
  const ref = useRef(null);
  const instancia = useRef(null);

  useEffect(() => {
    instancia.current = echarts.init(ref.current, null, { renderer: 'canvas' });
    const observador = new ResizeObserver(() => instancia.current?.resize());
    observador.observe(ref.current);
    return () => {
      observador.disconnect();
      instancia.current?.dispose();
      instancia.current = null;
    };
  }, []);

  useEffect(() => {
    if (!instancia.current || !opcoes) return;
    instancia.current.setOption({ ...BASE, ...opcoes, tooltip: { ...BASE.tooltip, ...(opcoes.tooltip || {}) } }, true);
  }, [opcoes]);

  return (
    <div
      ref={ref}
      className={`w-full ${className}`}
      style={{ height: altura }}
      role="img"
      aria-label={descricao}
    />
  );
}

export default Grafico;
