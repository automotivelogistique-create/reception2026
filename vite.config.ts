import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    // URL du serveur de production pour l'APK
    // Sur Android, localhost ne fonctionne pas → utiliser l'IP LAN du serveur Docker
    const prodApiUrl = 'http://10.0.0.188:8080';

    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
        proxy: {
          '/api': {
            target: 'http://localhost:8000',
            changeOrigin: true,
          }
        }
      },
      define: {
        __PROD_API_URL__: JSON.stringify(prodApiUrl),
      },
      build: {
        sourcemap: true,
      },
      plugins: [react()],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
