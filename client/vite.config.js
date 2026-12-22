import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Vite dev server proxies /api requests to the Express backend on port 4000.
 *
 * Why proxy?
 * - Keeps the browser talking to a single origin: http://localhost:5173
 * - HTTP-only session cookies work cleanly with SameSite=Lax (no CORS headaches)
 * - Matches the WebAuthn origin/RP ID we configure on the backend in Phase 3
 */
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
});
