import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the browser calls /api/... on the Vite server, and Vite forwards it to the
// backend on port 3000 with the /api prefix removed. This avoids CORS problems while developing.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_BACKEND_URL ?? 'http://localhost:3000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
  },
});
