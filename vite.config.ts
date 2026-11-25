import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');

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
            // Pas d'IP en dur : l'utilisateur configure via l'écran de connexion (localStorage)
        },
        build: {
            sourcemap: true,
        },
        plugins: [
            react(),
            VitePWA({
                registerType: 'prompt',
                includeAssets: ['favicon.ico', 'robots.txt'],
                manifest: {
                    name: 'Logistique Réception',
                    short_name: 'Réception',
                    description: 'Application de réception et préparation logistique',
                    theme_color: '#2563eb',
                    background_color: '#f8fafc',
                    display: 'standalone',
                    orientation: 'portrait',
                    scope: '/',
                    start_url: '/',
                    icons: [
                        { src: '/icons/icon-72x72.png', sizes: '72x72', type: 'image/png' },
                        { src: '/icons/icon-96x96.png', sizes: '96x96', type: 'image/png' },
                        { src: '/icons/icon-128x128.png', sizes: '128x128', type: 'image/png' },
                        { src: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
                        { src: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
                    ]
                },
                workbox: {
                    // CRITICAL: Exclude SSE endpoints from caching
                    navigateFallbackDenylist: [/^\/api\/events/, /^\/prep\/api\/events/],
                    // Import custom SW logic for token handling
                    importScripts: ['/sw-custom.js'],
                    runtimeCaching: [
                        {
                            // Exclude SSE endpoints from caching
                            urlPattern: ({ url }) => url.pathname.includes('/api/events') || url.pathname.includes('/prep/api/events'),
                            handler: 'NetworkOnly'
                        },
                        {
                            // Cache API responses with NetworkFirst strategy
                            urlPattern: ({ url }) => url.pathname.startsWith('/api/') || url.pathname.startsWith('/prep/api/'),
                            handler: 'NetworkFirst',
                            options: {
                                networkTimeoutSeconds: 10,
                                cacheName: 'api-cache',
                                expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 } // 24h
                            }
                        },
                        {
                            // Cache static assets with CacheFirst
                            urlPattern: ({ url }) => url.pathname.match(/\.(js|css|png|jpg|jpeg|svg|woff2?)$/),
                            handler: 'CacheFirst',
                            options: {
                                cacheName: 'assets',
                                expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 30 } // 30 days
                            }
                        }
                    ]
                }
            }),
            react()
        ],
        resolve: {
            alias: {
                '@': path.resolve(__dirname, '.'),
            }
        }
    };
});