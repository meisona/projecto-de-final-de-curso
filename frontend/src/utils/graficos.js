// Constantes e formatadores dos gráficos (sem importar o ECharts)

/**
 * Cores dos gráficos (validadas para daltonismo, a partir do logótipo).
 * Séries: verde da marca + âmbar. Estados: pago / pendente / atrasado.
 */
export const CORES = {
  serie1: '#3e753e',
  serie2: '#ee8a3c',
  pago: '#3e753e',
  pendente: '#f2a600',
  atrasado: '#dc2626',
  texto: '#374151',
  textoSuave: '#6b7280',
  grelha: '#eef0ec',
  eixo: '#d1d5db'
};

export const kzCurto = (v) => {
  const n = Number(v || 0);
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} M`;
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} mil`;
  return n.toLocaleString('pt-PT');
};

export const kz = (v) =>
  `${Number(v || 0).toLocaleString('pt-PT', { maximumFractionDigits: 2 }).replace(/\./g, ' ')} Kz`;
