import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Same-origin in dev: the browser talks to Vite, Vite forwards API calls to the API server.
    proxy: {
      // 127.0.0.1, not localhost: on Windows/Node, localhost may resolve to IPv6 (::1).
      '/api': 'http://127.0.0.1:3000',
      '/health': 'http://127.0.0.1:3000',
    },
  },
  // 'hidden': maps are generated for error tracking but not referenced from the shipped bundle.
  // The AI chat (ElevenLabs) is one big chunk, loaded only when someone opens it.
  build: { sourcemap: 'hidden', chunkSizeWarningLimit: 700 },
});
