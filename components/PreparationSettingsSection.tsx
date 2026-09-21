import React, { useEffect, useMemo, useState } from 'react';
import { Settings as SettingsIcon, Wifi, RefreshCw, Save } from 'lucide-react';
import { Settings } from '../preparation/components/Settings';
import { User, UserRole, PermissionConfig, GlobalSettings, IgnoredMaterial, DEFAULT_PERMISSIONS } from '../preparation/types';
import { useToast } from './Toast';
const PREP_API = '/prep/api';

const defaultGlobalSettings: GlobalSettings = {
  timePerLine: 2,
  enableLaunchDate: false,
  launchDateLabel: 'Date Lancement',
  enableUap: false,
  uapLabel: 'UAP',
  uapList: [],
  showScoreGlobal: false,
  showRapidity: false,
  showPrecision: false,
  showAttendance: false,
  showCadence: false,
};

// Mappe le rôle de la plateforme Réception → rôle OptiPick pour la matrice RBAC
const mapPlatformRole: Record<string, UserRole> = {
  Administrateur: 'admin',
  Superviseur: 'supervisor',
  Magasinier: 'warehouse',
  Portail: 'portal',
};

interface SyncData {
  orders: any[];
  users: User[];
  messages: any[];
  settings: GlobalSettings;
  permissions: Record<UserRole, PermissionConfig>;
  ignored_materials: IgnoredMaterial[];
}

export const PreparationSettingsSection: React.FC<{ platformRole: string }> = ({ platformRole }) => {
  const { toast } = useToast();
  const [sync, setSync] = useState<SyncData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isDirty, setIsDirty] = useState(false);

  const currentUser = useMemo(() => {
    const admin = (sync?.users || []).find(u => u.role === 'admin') || sync?.users[0];
    return admin || { id: 'current', username: 'admin', password: '', role: 'admin', fullName: 'Administrateur' };
  }, [sync]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${PREP_API}/sync`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`sync ${res.status}`);
      const data = await res.json();
      setSync({
        orders: data.orders || [],
        users: data.users || [],
        messages: data.messages || [],
        settings: { ...defaultGlobalSettings, ...(data.settings || {}) },
        permissions: Object.keys(data.permissions || {}).length > 0 ? { ...DEFAULT_PERMISSIONS, ...data.permissions } : DEFAULT_PERMISSIONS,
        ignored_materials: data.ignored_materials || [],
      });
    } catch (e: any) {
      toast(`Erreur de synchronisation OptiPick : ${e.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const currentRole = useMemo(() => mapPlatformRole[platformRole] || 'admin', [platformRole]) as UserRole;

  const markDirty = () => setIsDirty(true);

  const handleUpdatePermissions = (role: UserRole, key: keyof PermissionConfig, value: boolean) => {
    if (!sync) return;
    const next = { ...sync.permissions };
    next[role] = { ...next[role], [key]: value };
    setSync({ ...sync, permissions: next });
    markDirty();
  };

  const handleResetDefaults = () => {
    if (!confirm('Réinitialiser tous les droits OptiPick aux valeurs par défaut ?')) return;
    markDirty();
  };

  const handleAddUser = async (u: Omit<User, 'id'>) => {
    if (!sync) return;
    const newUser: User = { ...u, id: crypto.randomUUID() };
    try {
      await fetch(`${PREP_API}/users`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newUser) });
      await load(); toast('Utilisateur OptiPick ajouté.', 'success');
    } catch (e: any) { toast(`Erreur : ${e.message}`, 'error'); }
  };

  const handleDeleteUser = async (id: string) => {
    if (!confirm('Supprimer cet utilisateur OptiPick ?')) return;
    try {
      await fetch(`${PREP_API}/users/${id}`, { method: 'DELETE' });
      await load(); toast('Utilisateur OptiPick supprimé.', 'success');
    } catch (e: any) { toast(`Erreur : ${e.message}`, 'error'); }
  };

  const handleResetPassword = async (id: string, newPass: string) => {
    if (!sync) return;
    const target = sync.users.find(u => u.id === id);
    if (!target) return;
    try {
      await fetch(`${PREP_API}/users`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...target, password: newPass }) });
      await load(); toast('Mot de passe réinitialisé.', 'success');
    } catch (e: any) { toast(`Erreur : ${e.message}`, 'error'); }
  };

  const handleUpdateGlobalSettings = (settings: GlobalSettings) => {
    if (!sync) return;
    setSync({ ...sync, settings });
    markDirty();
  };

  const handleUpdateServerUrl = (url: string) => {
    // En mode Docker, l'URL est imposée (same-origin /prep/api). Aucun réglage côté serveur.
    toast('URL serveur imposée par l\'infrastructure Docker (same-origin /prep/api).', 'info');
  };

  const saveAll = async () => {
    if (!sync) return;
    try {
      await fetch(`${PREP_API}/permissions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sync.permissions) });
      await fetch(`${PREP_API}/settings`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sync.settings) });
      await fetch(`${PREP_API}/ignored-materials`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sync.ignored_materials) });
      setIsDirty(false);
      toast('Configuration OptiPick enregistrée dans la base.', 'success');
    } catch (e: any) {
      toast(`Erreur d'enregistrement : ${e.message}`, 'error');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-3 p-6 text-slate-600">
        <RefreshCw className="h-5 w-5 animate-spin" />
        <span>Chargement de la configuration OptiPick…</span>
      </div>
    );
  }

  if (!sync) {
    return (
      <div className="p-6 text-rose-600 flex items-center gap-2">
        <span>Impossible de charger la configuration OptiPick.</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-600/10 rounded-lg text-indigo-600"><SettingsIcon className="h-5 w-5" /></div>
          <div>
            <h2 className="text-lg font-bold text-slate-800">Configuration OptiPick (Préparation)</h2>
            <p className="text-xs text-slate-500">Gestion des comptes, droits et paramètres du module de préparation. Les données sont stockées sur la base de données de réception.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Wifi className={`h-4 w-4 ${sync.users.length ? 'text-emerald-500' : 'text-rose-400'}`} />
          <span className="text-xs text-slate-500">{sync.users.length} comptes OptiPick</span>
          <span className={`text-xs px-2 py-0.5 rounded ${isDirty ? 'bg-amber-100 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>{isDirty ? 'Modifications non sauvegardées' : 'Synchro BD'}</span>
        </div>
      </div>

      <Settings
        currentRole={currentRole}
        currentUser={currentUser}
        permissions={sync.permissions}
        onUpdatePermissions={handleUpdatePermissions}
        onResetDefaults={handleResetDefaults}
        users={sync.users}
        onAddUser={handleAddUser}
        onDeleteUser={handleDeleteUser}
        onResetPassword={handleResetPassword}
        globalSettings={sync.settings}
        onUpdateGlobalSettings={handleUpdateGlobalSettings}
        serverUrl={PREP_API}
        onUpdateServerUrl={handleUpdateServerUrl}
      />

      {isDirty && (
        <div className="flex justify-end">
          <button
            onClick={saveAll}
            className="px-5 py-2.5 bg-indigo-600 text-white font-bold rounded-xl shadow-md hover:bg-indigo-700 transition-all flex items-center gap-2"
          >
            <Save size={18} />
            Enregistrer la configuration OptiPick
          </button>
        </div>
      )}
    </div>
  );
};
