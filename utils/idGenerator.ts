// Générateur d'identifiants UUID v4 pour le client
// Utilise l'API crypto native du navigateur lorsque disponible (Secure context)
// Sinon utilise une implémentation de secours basée sur Math.random()

export function generateId(): string {
  // Version UUID v4
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (crypto.getRandomValues ? crypto.getRandomValues(new Uint32Array(1))[0] : Math.random()) * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

export function generateIdempotencyKey(entityType: string, entityId: string, action: string): string {
  // Génère une clé unique pour chaque opération
  // Format : entityType|entityId|action|timestamp|random
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substr(2, 8);
  return `${entityType}|${entityId}|${action}|${timestamp}|${random}`;
}

export function isValidUuid(uuid: string): boolean {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(uuid);
}
