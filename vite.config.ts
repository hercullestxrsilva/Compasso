import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  // Folder of the site where it is published (BASE_PATH=/Compasso/ on GitHub Pages); on the computer, the root.
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  server: {
    port: 5188,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:8787' },
    // Test reports written into the project must not reload the page being used.
    watch: { ignored: ['**/playwright-report/**', '**/test-results/**'] },
  },
  preview: { port: 4188, strictPort: true },
  build: { chunkSizeWarningLimit: 1100 },
});
