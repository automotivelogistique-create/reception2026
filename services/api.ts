// URL du serveur : IP/port stockés dans localStorage (port 8080 fixe) ou fallback
// URL du serveur + token APK injecté (pour accès direct sans login)
export function getApiBase(): string {
  const storedIp = localStorage.getItem('server_ip');
  const storedPort = localStorage.getItem('server_port') || '8080';
  if (storedIp) {
    return `http://${storedIp}:${storedPort}`;
  }
  // Fallback pour dev ou première installation
  return import.meta.env.VITE_API_URL || '';
}

export function setServerConfig(ip: string, port: string) {
  localStorage.setItem('server_ip', ip);
  localStorage.setItem('server_port', port || '8080');
}

export function getServerConfig(): { ip: string; port: string } {
  return {
    ip: localStorage.getItem('server_ip') || '',
    port: localStorage.getItem('server_port') || '8080',
  };
}

function getHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = localStorage.getItem('auth_token');
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

// Refresh token state to prevent multiple concurrent refresh attempts
let isRefreshing = false;
let refreshPromise: Promise<string | null> | null = null;

async function attemptRefresh(): Promise<string | null> {
  if (isRefreshing && refreshPromise) {
    return refreshPromise;
  }

  const refreshToken = localStorage.getItem('auth_refresh_token');
  if (!refreshToken) return null;

  isRefreshing = true;
  refreshPromise = (async () => {
    try {
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!res.ok) {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('auth_refresh_token');
        localStorage.removeItem('auth_user');
        return null;
      }
      const data = await res.json() as { access_token: string; refresh_token: string; user: any };
      localStorage.setItem('auth_token', data.access_token);
      localStorage.setItem('auth_refresh_token', data.refresh_token);
      localStorage.setItem('auth_user', JSON.stringify(data.user));
      return data.access_token;
    } catch {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('auth_refresh_token');
      localStorage.removeItem('auth_user');
      return null;
    } finally {
      isRefreshing = false;
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function request<T>(path: string, options: RequestInit = {}, retries = 2): Promise<T> {
  const lastErr: Error[] = [];
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}${path}`, {
        ...options,
        headers: { ...getHeaders(), ...options.headers },
      });
      if (res.status === 401 && !path.includes('/api/auth/login') && !path.includes('/api/auth/refresh')) {
        const newToken = await attemptRefresh();
        if (newToken) {
          // Retry original request with new token
          const retryRes = await fetch(`${apiBase}${path}`, {
            ...options,
            headers: { ...getHeaders(), ...options.headers },
          });
          if (!retryRes.ok) {
            const err = await retryRes.json().catch(() => ({ detail: retryRes.statusText }));
            throw new Error(err.detail || `HTTP ${retryRes.status}`);
          }
          if (retryRes.status === 204) return undefined as T;
          return retryRes.json();
        }
        // Refresh failed or no refresh token -> forced logout
        localStorage.removeItem('auth_token');
        localStorage.removeItem('auth_refresh_token');
        localStorage.removeItem('auth_user');
        window.dispatchEvent(new CustomEvent('auth:unauthorized'));
        throw new Error('Session expirée');
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: res.statusText }));
        throw new Error(err.detail || `HTTP ${res.status}`);
      }
      if (res.status === 204) return undefined as T;
      return res.json();
    } catch (err) {
      lastErr.push(err as Error);
      if (attempt < retries && isRetryable(err)) {
        await new Promise(r => setTimeout(r, attempt * 1000));
      }
    }
  }
  throw lastErr[lastErr.length - 1];
}

function isRetryable(err: any): boolean {
  if (err instanceof TypeError) return true;
  const status = err.message?.startsWith('HTTP ') ? parseInt(err.message.slice(5)) : 0;
  return [502, 503, 504, 429].includes(status);
}

export const api = {
  auth: {
    login: (username: string, password: string) =>
      request<{ token: string; refresh_token: string; user: { id: string; username: string; role: string } }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      }),
    seed: () => request('/api/auth/seed', { method: 'POST' }),
  },

  sessions: {
    list: () => request<Array<SessionApi>>('/api/sessions/'),
    get: (id: string) => request<SessionDetailApi>(`/api/sessions/${id}`),
    create: (data: CreateSessionPayload) => request<SessionApi>('/api/sessions/', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: { status?: string; palette_count?: number }) =>
      request<SessionApi>(`/api/sessions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request<void>(`/api/sessions/${id}`, { method: 'DELETE' }),
    addScan: (sessionId: string, data: { code: string; quantity: number; order_number?: string; designation?: string; location?: string; palette_id?: string; source?: string; operator?: string; qc_required?: boolean; qc_status?: string; conforming_quantity?: number; non_conforming_quantity?: number; qc_procedure?: any; qc_released?: boolean; qc_checked_by?: string }) =>
      request<ScannedItemApi>(`/api/sessions/${sessionId}/scans`, { method: 'POST', body: JSON.stringify(data) }),
    updateScanQc: (sessionId: string, scanId: string, data: { qc_status: string; qc_checked_by: string; non_conformity_type?: string; decision_type?: string; rejected_quantity?: number; conforming_quantity?: number; non_conforming_quantity?: number; qc_procedure?: any; qc_release?: boolean }) =>
      request<ScannedItemApi>(`/api/sessions/${sessionId}/scans/${scanId}/qc`, { method: 'PUT', body: JSON.stringify(data) }),
    updateItemExpected: (sessionId: string, data: { code: string; order_number?: string; expected_qty: number }) =>
      request<InvoiceItemApi>(`/api/sessions/${sessionId}/items`, { method: 'PUT', body: JSON.stringify(data) }),
    stats: (id: string) => request<SessionStatsApi>(`/api/sessions/${id}/stats`),
  },

  articles: {
    list: (q = '') => request<Array<ArticleApi>>(`/api/articles/?q=${encodeURIComponent(q)}`),
    create: (data: { code: string; designation?: string; unit?: string; weight?: number }) =>
      request<ArticleApi>('/api/articles/', { method: 'POST', body: JSON.stringify(data) }),
    delete: (id: string) => request<void>(`/api/articles/${id}`, { method: 'DELETE' }),
  },

  clients: {
    list: () => request<Array<ClientApi>>('/api/clients/'),
    create: (data: { code: string; name: string; contact?: string; address?: string; email?: string; phone?: string }) =>
      request<ClientApi>('/api/clients/', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: { code: string; name: string; contact?: string; address?: string; email?: string; phone?: string }) =>
      request<ClientApi>(`/api/clients/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request<void>(`/api/clients/${id}`, { method: 'DELETE' }),
  },

  suppliers: {
    list: () => request<Array<SupplierApi>>('/api/suppliers/'),
    create: (data: { code: string; name: string; contact?: string; address?: string; email?: string; phone?: string }) =>
      request<SupplierApi>('/api/suppliers/', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: { code: string; name: string; contact?: string; address?: string; email?: string; phone?: string }) =>
      request<SupplierApi>(`/api/suppliers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request<void>(`/api/suppliers/${id}`, { method: 'DELETE' }),
  },

  config: {
    get: () => request<Record<string, any>>('/api/config/'),
    save: (config: Record<string, any>) => request<Record<string, any>>('/api/config/', { method: 'PUT', body: JSON.stringify({ config }) }),
    saveCounter: (config: Record<string, any>) => request<Record<string, any>>('/api/config/counter', { method: 'PUT', body: JSON.stringify({ config }) }),
    getRights: () => request<Array<{ id: string; name: string; roles: Record<string, boolean> }>>('/api/config/rights'),
    saveRights: (rights: Array<{ id: string; name: string; roles: Record<string, boolean> }>) =>
      request<Array<{ id: string; name: string; roles: Record<string, boolean> }>>('/api/config/rights', { method: 'PUT', body: JSON.stringify({ rights }) }),
  },

  dashboard: {
    stats: () => request<DashboardStatsApi>('/api/dashboard/stats'),
  },

  reports: {
    generate: (sessionId: string) => request<{ report: string }>(`/api/reports/${sessionId}`),
  },

  quality: {
    listRedList: () => request<Array<QualityRedListApi>>('/api/quality/red-list'),
    addToRedList: (data: { article_code: string; designation?: string; reason: string; criteria?: any[] }) =>
      request<QualityRedListApi>('/api/quality/red-list', { method: 'POST', body: JSON.stringify(data) }),
    removeFromRedList: (entryId: string) => request<void>(`/api/quality/red-list/${entryId}`, { method: 'DELETE' }),
    updateCriteria: (entryId: string, criteria: any[]) =>
      request<QualityRedListApi>(`/api/quality/red-list/${entryId}/criteria`, { method: 'PUT', body: JSON.stringify({ criteria }) }),
    closeRedList: (entryId: string) =>
      request<QualityRedListApi>(`/api/quality/red-list/${entryId}/close`, { method: 'PUT' }),
    resetCounter: (entryId: string) =>
      request<QualityRedListApi>(`/api/quality/red-list/${entryId}/reset-counter`, { method: 'PUT' }),
  },

  users: {
    list: () => request<Array<{ id: string; username: string; role: string; created_at: string }>>('/api/users/'),
    create: (data: { username: string; password: string; role: string }) =>
      request<{ id: string; username: string; role: string; created_at: string }>('/api/users/', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: { username: string; password?: string; role: string }) =>
      request<{ id: string; username: string; role: string; created_at: string }>(`/api/users/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request<void>(`/api/users/${id}`, { method: 'DELETE' }),
  },
};

export function setAuthToken(token: string) {
  localStorage.setItem('auth_token', token);
}

export function setRefreshToken(token: string) {
  localStorage.setItem('auth_refresh_token', token);
}

export function clearAuthToken() {
  localStorage.removeItem('auth_token');
}

export function clearRefreshToken() {
  localStorage.removeItem('auth_refresh_token');
}

export function getAuthToken(): string | null {
  return localStorage.getItem('auth_token');
}

export function getRefreshToken(): string | null {
  return localStorage.getItem('auth_refresh_token');
}

export function getAuthUser(): { id: string; username: string; role: string } | null {
  const user = localStorage.getItem('auth_user');
  return user ? JSON.parse(user) : null;
}

export function setAuthUser(user: { id: string; username: string; role: string }) {
  localStorage.setItem('auth_user', JSON.stringify(user));
}

export interface SessionApi {
  id: string;
  type: string;
  reference: string;
  external_document_ref: string | null;
  third_party_name: string;
  third_party_id: string | null;
  third_party_type: string | null;
  status: string;
  palette_count: number;
  total_expected_qty?: number;
  total_scanned_qty?: number;
  anomaly_count?: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface SessionDetailApi extends SessionApi {
  invoice_items: InvoiceItemApi[];
  scanned_items: ScannedItemApi[];
}

export interface InvoiceItemApi {
  id: string;
  session_id: string;
  order_number: string | null;
  code: string;
  designation: string | null;
  expected_qty: number;
  unit_price: number;
  location: string | null;
  colis: string | null;
  created_at: string;
}

export interface ScannedItemApi {
  id: string;
  session_id: string;
  code: string;
  order_number: string | null;
  quantity: number;
  designation: string | null;
  location: string | null;
  palette_id: string | null;
  source: string;
  operator: string | null;
  scanned_at: string;
  qc_required?: boolean;
  qc_status?: string;
  qc_checked_by?: string;
  qc_checked_at?: string;
  non_conformity_type?: string;
  decision_type?: string;
  rejected_quantity?: number;
  // Nouveaux champs pour le contrôle qualité détaillé
  conforming_quantity?: number;  // Quantité conforme validée par contrôleur qualité
  non_conforming_quantity?: number;  // Quantité non-conforme détaillée
  qc_procedure?: any;
  qc_released?: boolean;
  qc_released_at?: string;
  qc_released_by?: string;
}

export interface QualityRedListApi {
  id: string;
  article_code: string;
  designation: string | null;
  reason: string;
  success_counter: number;
  criteria: any[] | null;
  status: string;
  created_at: string;
}

export interface ArticleApi {
  id: string;
  code: string;
  designation: string | null;
  unit: string;
  weight: number;
  created_at: string;
}

export interface ClientApi {
  id: string;
  code: string;
  name: string;
  contact: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
  created_at: string;
}

export interface SupplierApi {
  id: string;
  code: string;
  name: string;
  contact: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
  created_at: string;
}

export interface SessionStatsApi {
  total_expected: number;
  total_scanned: number;
  unique_palettes: number;
  invoice_lines: number;
  scan_count: number;
}

export interface DashboardStatsApi {
  total_sessions: number;
  completed_sessions: number;
  total_anomalies: number;
  sessions_by_status: Record<string, number>;
  recent_sessions: Array<{
    id: string;
    reference: string;
    third_party: string;
    status: string;
    type: string;
    created_at: string;
    total_expected_qty?: number;
    total_scanned_qty?: number;
    anomaly_count?: number;
  }>;
  sessions_summary: Array<{
    id: string;
    reference: string;
    third_party: string;
    status: string;
    type: string;
    created_at: string;
    total_expected_qty: number;
    total_scanned_qty: number;
    anomaly_count: number;
  }>;
}

export interface CreateSessionPayload {
  type: string;
  reference: string;
  external_document_ref?: string;
  third_party_name: string;
  third_party_id?: string;
  third_party_type?: string;
  invoice_items: Array<{
    order_number?: string;
    code: string;
    designation?: string;
    expected_qty: number;
    unit_price?: number;
    location?: string;
    colis?: string;
  }>;
}

