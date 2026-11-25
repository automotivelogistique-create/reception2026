
export interface Message {
  id: string;
  senderId: string;
  receiverId: string;
  type: 'text' | 'image';
  content: string;
  timestamp: string;
  isRead: boolean;
}

export interface PreparationLog {
  id: string;
  timestamp: string;
  previousQuantity: number;
  newQuantity: number;
  userId?: string;
  username?: string;
}

export interface ReplenishmentLog {
  id: string;
  timestamp: string;
  quantityAdded: number;
  userId: string;
  username: string;
}

export type ShortageStatus = 'pending' | 'partially_replenished' | 'replenished' | 'semi_finished' | 'archived' | 'cancelled';

export interface Material {
  id: string;
  materialCode: string;
  designation: string;
  quantity: number;
  pickedQuantity: number;
  unit: string;
  location: string;
  history: PreparationLog[];
  replenishedQuantity?: number;
  replenishmentHistory?: ReplenishmentLog[];
  abandonedQuantity?: number;
  abandonmentHistory?: ReplenishmentLog[];
  shortageStatus?: ShortageStatus;
  isShortageResolved?: boolean;
  receivedQuantity?: number;
  packageNumber?: string;
  isValidated?: boolean;
}

export type TimerStatus = 'idle' | 'running' | 'paused' | 'finished';

export interface TimerState {
  seconds: number;
  status: TimerStatus;
  lastStartTime?: string;
}

export type OrderPriority = 'normal' | 'urgent' | 'very_urgent';

export interface ManufacturingOrder {
  id: string;
  workOrderNumber: string;
  productCode: string;
  targetQuantity: number;
  status: 'pending' | 'in_progress' | 'finished' | 'delivered' | 'cancelled';
  createdAt: string;
  updatedAt?: string;
  updatedBy?: string;
  version?: string;
  estimatedTimeMinutes: number;
  materials: Material[];
  timer: TimerState;
  isBlocked?: boolean;
  assignedToUserId?: string;
  priority: OrderPriority;
  launchDate?: string;
  uap?: string;
}

export type OrderStatus = ManufacturingOrder['status'];

export interface GenerateOrderData {
  workOrderNumber: string;
  productCode: string;
  targetQuantity: number;
  materials: Omit<Material, 'id' | 'pickedQuantity' | 'history'>[];
  launchDate?: string;
  uap?: string;
}

export interface GenerateOrdersResponse {
  orders: GenerateOrderData[];
}

export interface ReceptionData {
  materialCode: string;
  receivedQty: number;
  packageNum: string;
}

export type UserRole = 'admin' | 'supervisor' | 'warehouse' | 'portal';

export interface FilterConfig {
  text?: string;
  statuses: string[];
  uap?: string[];
  assignees?: string[];
  dateType?: 'all' | 'between' | 'before' | 'after' | 'exact';
  dateStart?: string;
  dateEnd?: string;
}

export interface SavedView {
  id: string;
  name: string;
  isFavorite: boolean;
  isDefault: boolean;
  filters: FilterConfig;
  grouping: string[];
}

export interface UserPreferences {
  filterText?: string;
  statusFilters?: string[];
  groupBy?: string;
  subGroupBy?: string;
  savedViews?: SavedView[];
  lastActiveViewId?: string;
  dashboardSavedViews?: SavedView[];
  lastActiveDashboardViewId?: string;
}

export interface IgnoredMaterial {
  code: string;
  designation: string;
  sourceFile?: string;
  importedAt?: string;
}

export interface GlobalSettings {
  timePerLine: number;
  enableLaunchDate: boolean;
  launchDateLabel?: string;
  enableUap: boolean;
  uapLabel?: string;
  uapList: string[];
  // Visibility Flags for Dashboard Performance Indicators
  showScoreGlobal?: boolean;
  showRapidity?: boolean;
  showPrecision?: boolean;
  showAttendance?: boolean;
  showCadence?: boolean;
}

export interface User {
  id: string;
  username: string;
  password: string;
  role: UserRole;
  fullName: string;
  preferences?: UserPreferences;
}

export interface PermissionConfig {
  canImport: boolean;
  canDeleteOrder: boolean;
  canEditOrderDetails: boolean;
  canBlockOrder: boolean;
  canManageShortages: boolean;
  canResetReceptions: boolean;
  canResetPreparation: boolean;
  canExportData: boolean;
  canDeliverOrder: boolean;
  canAccessSettings: boolean;
}

export const DEFAULT_PERMISSIONS: Record<UserRole, PermissionConfig> = {
  admin: {
    canImport: true,
    canDeleteOrder: true,
    canEditOrderDetails: true,
    canBlockOrder: true,
    canManageShortages: true,
    canResetReceptions: true,
    canResetPreparation: true,
    canExportData: true,
    canDeliverOrder: true,
    canAccessSettings: true,
  },
  supervisor: {
    canImport: true,
    canDeleteOrder: true,
    canEditOrderDetails: true,
    canBlockOrder: true,
    canManageShortages: true,
    canResetReceptions: false,
    canResetPreparation: true,
    canExportData: true,
    canDeliverOrder: true,
    canAccessSettings: false,
  },
  warehouse: {
    canImport: false,
    canDeleteOrder: false,
    canEditOrderDetails: true,
    canBlockOrder: false,
    canManageShortages: false,
    canResetReceptions: false,
    canResetPreparation: true,
    canExportData: false,
    canDeliverOrder: false,
    canAccessSettings: false,
  },
  portal: {
    canImport: false,
    canDeleteOrder: false,
    canEditOrderDetails: true,
    canBlockOrder: false,
    canManageShortages: false,
    canResetReceptions: false,
    canResetPreparation: true,
    canExportData: false,
    canDeliverOrder: false,
    canAccessSettings: false,
  }
};


