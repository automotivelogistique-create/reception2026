// Custom Service Worker logic for token handling
// This file will be imported by the generated SW

// Message types for SW communication
const SW_MESSAGE_TYPES = {
  SET_AUTH_TOKEN: 'SET_AUTH_TOKEN',
  CLEAR_AUTH_TOKEN: 'CLEAR_AUTH_TOKEN',
};

let authToken = null;

self.addEventListener('message', (event) => {
  const { type, token } = event.data;

  switch (type) {
    case SW_MESSAGE_TYPES.SET_AUTH_TOKEN:
      authToken = token;
      break;
    case SW_MESSAGE_TYPES.CLEAR_AUTH_TOKEN:
      authToken = null;
      break;
  }
});

// Intercept fetch requests to add auth token for API calls
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Only add token for API requests (not SSE endpoints)
  const isApiRequest = url.pathname.startsWith('/api/') || url.pathname.startsWith('/prep/api/');
  const isSseRequest = url.pathname.includes('/api/events') || url.pathname.includes('/prep/api/events');

  if (isApiRequest && !isSseRequest && authToken) {
    const headers = new Headers(event.request.headers);
    headers.set('Authorization', `Bearer ${authToken}`);

    const modifiedRequest = new Request(event.request, {
      headers,
    });

    event.respondWith(fetch(modifiedRequest));
  }
});

// Tell Workbox to skip waiting and claim clients
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});