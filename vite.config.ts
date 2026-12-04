import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const typeracerProxy = {
  '/api/typeracer': {
    target: 'https://data.typeracer.com',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api\/typeracer/, ''),
  },
};

export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/layout-lab/' : '/',
  plugins: [react()],
  server: {
    proxy: typeracerProxy,
  },
  preview: {
    proxy: typeracerProxy,
  },
  worker: {
    format: 'es',
  },
});
