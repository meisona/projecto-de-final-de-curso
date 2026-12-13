import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000
  },
  build: {
    // O ECharts fica num ficheiro próprio (~520 kB, carregado só nas páginas com gráficos)
    chunkSizeWarningLimit: 600
  }
})
