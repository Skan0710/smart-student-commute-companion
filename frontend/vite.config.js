import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import securityHeaders from './vite-plugins/securityHeaders.js';
import envGuard from './vite-plugins/envGuard.js';

// The backend reads backend/.env first, then the root .env: follow the same order
const backendEnv = {
  ...loadEnv('development', path.resolve(__dirname, '..'), ''),
  ...loadEnv('development', path.resolve(__dirname, '../backend'), '')
};
const backendUrl = `http://127.0.0.1:${backendEnv.PORT || 5000}`;

export default defineConfig(({ command }) => {
  // The root .env sets NODE_ENV=development for the backend. Vite reads the same
  // file and would then ship React's slow development build, so ignore it here
  if (command === 'build') process.env.VITE_USER_NODE_ENV = '';

  return {
    plugins: [react(), securityHeaders(), envGuard()],
    envDir: path.resolve(__dirname, '..'),
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src')
      }
    },
    build: {
      rollupOptions: {
        // The second page is where Microsoft's sign-in window returns (Teams import)
        input: {
          index: path.resolve(__dirname, 'index.html'),
          'ms-redirect': path.resolve(__dirname, 'ms-redirect.html')
        }
      }
    },
    server: {
      port: 5173,
      // The backend only trusts :5173, so moving to another port would break sign-in
      strictPort: true,
      proxy: {
        '/api': {
          target: backendUrl,
          changeOrigin: true
        },
        '/socket.io': {
          target: backendUrl,
          ws: true
        }
      }
    }
  };
});
