import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// A beta é publicada no GitHub Pages em /poker-fichas/beta/
export default defineConfig({
  base: '/poker-fichas/beta/',
  plugins: [react()],
  build: { outDir: '../beta', emptyOutDir: true, sourcemap: false },
  test: { environment: 'node' },
});
