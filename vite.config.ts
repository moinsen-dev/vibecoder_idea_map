import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const webPort = Number(process.env.VITE_DEV_PORT ?? 5173);
const apiPort = Number(process.env.VITE_API_PORT ?? 3000);

export default defineConfig({
  plugins: [react()],
  server: {
    port: webPort,
    strictPort: true,
    proxy: {
      '/api': `http://127.0.0.1:${apiPort}`,
      '^/(llms\\.txt|robots\\.txt|sitemap\\.xml|feed\\.xml|openapi\\.json|skill\\.md|skills/.*)$': `http://127.0.0.1:${apiPort}`,
      // Idea pages: agents get the server-rendered page, browsers in dev get the SPA (which opens the idea itself).
      '/i/': {
        target: `http://127.0.0.1:${apiPort}`,
        bypass: (request) => (request.headers.accept?.includes('text/html') ? '/index.html' : undefined),
      },
    }
  },
  build: {
    sourcemap: false
  }
});
