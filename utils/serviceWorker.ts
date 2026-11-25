/**
 * Service Worker communication utilities (client-side)
 * Handles sending auth token to SW for authenticated offline requests
 */

// Message types for SW communication
const SW_MESSAGE_TYPES = {
  SET_AUTH_TOKEN: 'SET_AUTH_TOKEN',
  CLEAR_AUTH_TOKEN: 'CLEAR_AUTH_TOKEN',
} as const;

/**
 * Send the auth token to the service worker via postMessage
 * The SW will store this token and include it in fetch requests for API calls
 */
export function sendTokenToSW(token: string): void {
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({
      type: SW_MESSAGE_TYPES.SET_AUTH_TOKEN,
      token,
    });
  }
}

/**
 * Clear the auth token from the service worker (on logout)
 */
export function clearTokenFromSW(): void {
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({
      type: SW_MESSAGE_TYPES.CLEAR_AUTH_TOKEN,
    });
  }
}