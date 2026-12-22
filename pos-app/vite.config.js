import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/pos/',
  build: {
    outDir: '../pos',
    emptyOutDir: true,
    sourcemap: false,
    minify: 'esbuild',
  },
});
