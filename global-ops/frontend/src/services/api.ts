import type { Order, OrderStats, Article, ArticleMovement, ProductionLine, BacklogItem, BacklogStats, PlanningItem, PlanningStats, Client, Supplier, DashboardStats, LoginCredentials, AuthState } from '@/types';

const API_BASE = import.meta.env.VITE_API_URL || '';

function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem('globalops_token');
  return token ? { 'Authorization': `Bearer ${token}` } : {};
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders(), ...options.headers },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  auth: {
    login: (credentials: LoginCredentials) =>
      request<AuthState>('/api/auth/login', { method: 'POST', body: JSON.stringify(credentials) }),
    seed: () => request<{ message: string }>('/api/auth/seed', { method: 'POST' }),
  },
  orders: {
    list: (q = '', status = '') => request<Order[]>(`/api/orders/?q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}`),
    create: (data: Partial<Order>) => request<Order>('/api/orders/', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: number, data: Partial<Order>) => request<Order>(`/api/orders/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: number) => request<void>(`/api/orders/${id}`, { method: 'DELETE' }),
    stats: () => request<OrderStats>('/api/orders/stats'),
  },
  articles: {
    list: (q = '', category = '', status = '') => request<Article[]>(`/api/articles/?q=${encodeURIComponent(q)}&category=${encodeURIComponent(category)}&status=${encodeURIComponent(status)}`),
    get: (id: number) => request<Article>(`/api/articles/${id}`),
    create: (data: Partial<Article>) => request<Article>('/api/articles/', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: number, data: Partial<Article>) => request<Article>(`/api/articles/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: number) => request<void>(`/api/articles/${id}`, { method: 'DELETE' }),
    movements: (id: number, days = 30) => request<ArticleMovement[]>(`/api/articles/${id}/movements?days=${days}`),
  },
  productionLines: {
    list: () => request<ProductionLine[]>('/api/production-lines/'),
    update: (id: number, data: Partial<ProductionLine>) => request<ProductionLine>(`/api/production-lines/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  },
  backlog: {
    list: (status = '', priority = '') => request<BacklogItem[]>(`/api/backlog/?status=${encodeURIComponent(status)}&priority=${encodeURIComponent(priority)}`),
    create: (data: Partial<BacklogItem>) => request<BacklogItem>('/api/backlog/', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: number, data: Partial<BacklogItem>) => request<BacklogItem>(`/api/backlog/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: number) => request<void>(`/api/backlog/${id}`, { method: 'DELETE' }),
    stats: () => request<BacklogStats>('/api/backlog/stats'),
  },
  planning: {
    list: (week = 0, year = 0) => request<PlanningItem[]>(`/api/planning/?week=${week}&year=${year}`),
    create: (data: Partial<PlanningItem>) => request<PlanningItem>('/api/planning/', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: number, data: Partial<PlanningItem>) => request<PlanningItem>(`/api/planning/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    stats: () => request<PlanningStats>('/api/planning/stats'),
  },
  clients: {
    list: () => request<Client[]>('/api/clients/'),
    create: (data: Partial<Client>) => request<Client>('/api/clients/', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: number, data: Partial<Client>) => request<Client>(`/api/clients/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: number) => request<void>(`/api/clients/${id}`, { method: 'DELETE' }),
  },
  suppliers: {
    list: () => request<Supplier[]>('/api/suppliers/'),
    create: (data: Partial<Supplier>) => request<Supplier>('/api/suppliers/', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: number, data: Partial<Supplier>) => request<Supplier>(`/api/suppliers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: number) => request<void>(`/api/suppliers/${id}`, { method: 'DELETE' }),
  },
  dashboard: {
    stats: () => request<DashboardStats>('/api/dashboard/stats'),
    trend: () => request<{ day: string; value: number }[]>('/api/dashboard/trend'),
    activity: () => request<{ type: string; message: string; time_ago: string }[]>('/api/dashboard/activity'),
  },
};
