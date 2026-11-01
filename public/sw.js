// Service Worker vide — désactivé volontairement pour ce projet
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', () => self.clients.claim());

