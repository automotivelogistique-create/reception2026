export interface User {
  id: number;
  username: string;
  role: string;
}

export interface AuthState {
  token: string;
  user: User;
}

export interface Order {
  id: number;
  reference: string;
  article_code: string;
  designation: string | null;
  quantity: number;
  delivery_date: string | null;
  status: string;
  created_at: string;
}

export interface OrderStats {
  total: number;
  active: number;
  delayed: number;
  completed: number;
}

export interface Article {
  id: number;
  code: string;
  designation: string | null;
  category: string | null;
  unit: string | null;
  weight: number | null;
  stock_level: number | null;
  safety_stock: number | null;
  status: string | null;
  supplier_name: string | null;
  location: string | null;
  internal_code: string | null;
  production_time_min: number | null;
  created_at: string;
}

export interface ArticleMovement {
  id: number;
  article_id: number;
  type: string;
  quantity: number;
  reference: string | null;
  moved_at: string;
}

export interface ProductionLine {
  id: number;
  code: string;
  name: string;
  supervisor: string | null;
  target_units: number;
  completed_units: number;
  status: string;
  progress_pct?: number;
}

export interface BacklogItem {
  id: number;
  article_code: string;
  designation: string | null;
  category: string | null;
  ordered_qty: number;
  planned_qty: number;
  remaining_qty: number;
  status: string;
  lead_supplier: string | null;
  priority: string;
  created_at: string;
}

export interface BacklogStats {
  total_backlog: number;
  planning_coverage_pct: number;
  critical_priority: number;
  avg_lead_time_days: number;
}

export interface PlanningItem {
  id: number;
  sku: string;
  designation: string | null;
  target_qty: number;
  planned_qty: number;
  variance: number;
  status: string;
  week_number: number;
  year: number;
}

export interface PlanningStats {
  total_articles: number;
  total_units: number;
  capacity_used_pct: number;
  completed: number;
  in_production: number;
  delayed: number;
}

export interface Client {
  id: number;
  code: string;
  name: string;
  contact: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
}

export interface Supplier {
  id: number;
  code: string;
  name: string;
  contact: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
}

export interface DashboardStats {
  active_orders: number;
  delayed_items: number;
  global_efficiency: number;
  production_lines: ProductionLine[];
  weekly_trend: { day: string; value: number }[];
  recent_activity: { type: string; message: string; time_ago: string }[];
}

export interface LoginCredentials {
  username: string;
  password: string;
}
