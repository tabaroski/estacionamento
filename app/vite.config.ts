import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Em desenvolvimento o app roda na porta 5173 e repassa /api para o backend (3000).
// Na demonstração e em produção, o backend serve o app compilado (dist/) no mesmo endereço.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    proxy: { '/api': 'http://localhost:3000' },
  },
  build: { outDir: 'dist', emptyOutDir: true },
});
