import React, { createContext, useContext, useState, ReactNode, useEffect, useRef, useCallback } from 'react';
import { FeatureRight, DEFAULT_RIGHTS, Role, UserConfig, SystemConfig } from './types';
import { api, setAuthToken, clearAuthToken, getAuthToken, setRefreshToken, clearRefreshToken } from './services/api';
import { useSSE } from './hooks/useSSE';
import { useToast } from './components/Toast';
import { debounce } from './utils/debounce';
import { clearTokenFromSW } from './utils/serviceWorker';

interface AuthContextType {
  user: string | null;
  token: string | null;
  userRole: Role;
  setUserRole: (role: Role) => void;
  hasRight: (featureId: string) => boolean;
  rights: FeatureRight[];
  setRights: (rights: FeatureRight[] | ((prev: FeatureRight[]) => FeatureRight[])) => void;
  users: UserConfig[];
  setUsers: (users: UserConfig[]) => void;
  systemConfig: SystemConfig;
  setSystemConfig: (config: SystemConfig) => void;
  generateReference: () => Promise<string>;
  generateDeliveryReference: () => Promise<string>;
  login: (username: string, password: string) => Promise<{ username: string; role: string }>;
  logout: () => void;
  isLoading: boolean;
  error: string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<string | null>(() => {
    try {
      const stored = localStorage.getItem('auth_user');
      return stored ? JSON.parse(stored).username : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState<string | null>(getAuthToken());
  const [userRole, setUserRole] = useState<Role>(() => {
    try {
      const stored = localStorage.getItem('auth_user');
      return stored ? (JSON.parse(stored).role as Role) : 'Magasinier';
    } catch {
      return 'Magasinier';
    }
  });
  const [rights, setRights] = useState<FeatureRight[]>(DEFAULT_RIGHTS);
  const [users, setUsers] = useState<UserConfig[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [systemConfig, setSystemConfig] = useState<SystemConfig>(() => {
    const saved = localStorage.getItem('systemConfig');
    const defaultConfig: SystemConfig = { 
        receptionPrefix: 'BR', 
        receptionCounter: 1, 
        deliveryPrefix: 'BL',
        deliveryCounter: 1,
        kpiVisibility: { progression: true, anomalies: true, speed: true, efficiency: true },
        customKpis: [],
        widgets: [
            { id: '1', title: 'Receptions par Jour', dimension: 'date', metric: 'sessions', chartType: 'bar', sortOrder: 'asc', sortBy: 'dimension', limit: 7 },
            { id: '2', title: 'Top Fournisseurs (Anomalies)', dimension: 'supplier', metric: 'anomalies', chartType: 'pie', sortOrder: 'desc', sortBy: 'value', limit: 5 }
        ]
    };
    return saved ? { ...defaultConfig, ...JSON.parse(saved) } : defaultConfig;
  });
  const { toast } = useToast();
  const rightsRef = useRef(rights);
  rightsRef.current = rights;
  const systemConfigRef = useRef(systemConfig);
  systemConfigRef.current = systemConfig;
  const isFetchingRightsRef = useRef(false);
  const isFetchingConfigRef = useRef(false);
  const isFetchingUsersRef = useRef(false);
  const lastRightsRef = useRef<string | null>(null);
  const lastConfigRef = useRef<string | null>(null);
  const lastUsersRef = useRef<string | null>(null);

  useEffect(() => {
    localStorage.setItem('systemConfig', JSON.stringify(systemConfig));
  }, [systemConfig]);

  const fetchRights = async () => {
    if (isFetchingRightsRef.current) return;
    isFetchingRightsRef.current = true;
    try {
      const rightsList = await api.config.getRights();
      const serialized = JSON.stringify(rightsList);
      if (serialized !== lastRightsRef.current) {
        lastRightsRef.current = serialized;
        setRights(rightsList.map(r => ({
          id: r.id,
          name: r.name,
          roles: r.roles as Record<Role, boolean>,
        })));
      }
    } catch (err) {
      console.error('Failed to fetch rights:', err);
    } finally {
      isFetchingRightsRef.current = false;
    }
  };

  const fetchSystemConfig = async () => {
    if (isFetchingConfigRef.current) return;
    isFetchingConfigRef.current = true;
    try {
      const configData = await api.config.get();
      if (configData.system && typeof configData.system === 'object') {
        const serialized = JSON.stringify(configData.system);
        if (serialized !== lastConfigRef.current) {
          lastConfigRef.current = serialized;
          setSystemConfig(prev => ({ ...prev, ...configData.system }));
        }
      }
    } catch (err) {
      console.error('Failed to fetch system config:', err);
    } finally {
      isFetchingConfigRef.current = false;
    }
  };

  const syncRightsRef = useRef(
    debounce(async (updater: FeatureRight[] | ((prev: FeatureRight[]) => FeatureRight[])) => {
      const snapshot = rightsRef.current.map(r => ({...r, roles: {...r.roles}}));
      const newRights = typeof updater === 'function' ? updater(rightsRef.current) : updater;
      setRights(newRights);
      try {
        await api.config.saveRights(
          newRights.map(r => ({ id: r.id, name: r.name, roles: r.roles }))
        );
      } catch (err) {
        setRights(snapshot);
        toast(`Erreur droits : ${(err as Error).message}`, 'error');
      }
    }, 300)
  );

  const syncSystemConfigRef = useRef(
    debounce(async (newConfig: SystemConfig) => {
      const snapshot = { ...systemConfigRef.current };
      setSystemConfig(newConfig);
      localStorage.setItem('systemConfig', JSON.stringify(newConfig));
      try {
        await api.config.save({ system: newConfig });
      } catch (err) {
        setSystemConfig(snapshot);
        localStorage.setItem('systemConfig', JSON.stringify(snapshot));
        toast(`Erreur configuration : ${(err as Error).message}`, 'error');
      }
    }, 300)
  );

  // Définition de fetchUsers en premier
  

  const logout = useCallback(() => {
    clearAuthToken();
    clearRefreshToken();
    clearTokenFromSW();
    setToken(null);
    localStorage.removeItem('auth_user');
    setUser(null);
    setUserRole('Magasinier');
  }, []);

  // SSE real-time sync avec debounce déclarés avant useEffect
  const debouncedFetchConfig = useRef(debounce(fetchSystemConfig, 1000));
  const debouncedFetchRights = useRef(debounce(fetchRights, 1000));

  useSSE({
    onConfigChanged: () => debouncedFetchConfig.current(),
    onRightsChanged: () => debouncedFetchRights.current(),
  }, token, 60000);

  // Initialisation synchronisée
  useEffect(() => {
    const token = getAuthToken();
    if (token) {
      const storedUser = localStorage.getItem('auth_user');
      if (storedUser) {
        const parsed = JSON.parse(storedUser);
        setUser(parsed.username);
        setUserRole(parsed.role as Role);
        fetchUsers();
        fetchRights();
        fetchSystemConfig();
      }
    }
  }, []);

  // Écoute de l'événement d'expiration de session émis par services/api.ts (code 401)
  useEffect(() => {
    const handleUnauthorized = () => {
      logout();
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, [logout]);

  const fetchUsers = async () => {
    if (isFetchingUsersRef.current) return;
    isFetchingUsersRef.current = true;
    try {
      const userList = await api.users.list();
      const serialized = JSON.stringify(userList);
      if (serialized !== lastUsersRef.current) {
        lastUsersRef.current = serialized;
        setUsers(userList.map(u => ({ id: u.id, username: u.username, role: u.role })));
      }
    } catch (err) {
      console.error('Failed to fetch users:', err);
    } finally {
      isFetchingUsersRef.current = false;
    }
  };

  const login = async (username: string, password: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.auth.login(username, password);
      setAuthToken(response.token);
      setRefreshToken(response.refresh_token);
      setToken(response.token);
      setUser(response.user.username);
      setUserRole(response.user.role as Role);
      localStorage.setItem('auth_user', JSON.stringify(response.user));
      await Promise.all([fetchUsers(), fetchRights(), fetchSystemConfig()]);
      return response.user;
    } catch (err: any) {
      setError(err.message || 'Erreur de connexion');
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const generateReference = async () => {
    const current = systemConfigRef.current;
    const paddedCounter = String(current.receptionCounter).padStart(4, '0');
    const ref = `${current.receptionPrefix}-${paddedCounter}`;
    const newConfig = { ...current, receptionCounter: current.receptionCounter + 1 };
    setSystemConfig(newConfig);
    localStorage.setItem('systemConfig', JSON.stringify(newConfig));
    try {
      await api.config.saveCounter({ system: newConfig });
    } catch (err) {
      console.error('Failed to persist reception counter:', err);
    }
    return ref;
  };

  const generateDeliveryReference = async () => {
    const current = systemConfigRef.current;
    const prefix = current.deliveryPrefix || 'BL';
    const counter = current.deliveryCounter || 1;
    const paddedCounter = String(counter).padStart(4, '0');
    const ref = `${prefix}-${paddedCounter}`;
    const newConfig = { ...current, deliveryCounter: (current.deliveryCounter || 1) + 1 };
    setSystemConfig(newConfig);
    localStorage.setItem('systemConfig', JSON.stringify(newConfig));
    try {
      await api.config.saveCounter({ system: newConfig });
    } catch (err) {
      console.error('Failed to persist delivery counter:', err);
    }
    return ref;
  };

  const hasRight = (featureId: string): boolean => {
    const feature = rights.find(r => r.id === featureId);
    if (!feature) return false;
    return feature.roles[userRole] ?? false;
  };

  return (
    <AuthContext.Provider value={{ user, token, userRole, setUserRole, hasRight, rights, setRights: syncRightsRef.current, users, setUsers, systemConfig, setSystemConfig: syncSystemConfigRef.current, generateReference, generateDeliveryReference, login, logout, isLoading, error }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};







