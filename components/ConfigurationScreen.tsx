import React, { useState } from 'react';
import { Settings, Users, Key, Clock, Shield, Plus, Trash2, Edit, Save, RefreshCcw } from 'lucide-react';
import { Role, FeatureRight, DEFAULT_RIGHTS, UserConfig } from '../types';
import { useAuth } from '../AuthContext';
import { api } from '../services/api';
import { FormulaBuilder } from './FormulaBuilder';
import { WidgetBuilder } from './WidgetBuilder';
import { PreparationSettingsSection } from './PreparationSettingsSection';
import { useToast } from '../components/Toast';

type ConfigTab = 'Paramètres Système' | 'Droits d\'Accès' | 'Utilisateurs' | 'Gestion KPI' | 'Préparation';

interface ConfigurationScreenProps {
  rights: FeatureRight[];
  setRights: (rights: FeatureRight[]) => void;
  users: UserConfig[];
  setUsers: (users: UserConfig[]) => void;
}

interface KPIThreshold {
  id: string;
  name: string;
  badgeText: string;
  badgeStyle: string;
  metric: string;
  conditionOperator: string;
  conditionValue: number;
  action: string;
  actionMetadata?: Record<string, any>;
}

const DEFAULT_KPIS: KPIThreshold[] = [
  { id: '1', name: 'OTIF % - Critique', badgeText: 'Alerte Critique', badgeStyle: 'bg-rose-100 text-rose-700', metric: 'Supplier OTIF %', conditionOperator: '<', conditionValue: 80, action: 'Notification Manager' },
  { id: '2', name: 'OTIF % - Avertissement', badgeText: 'Avertissement', badgeStyle: 'bg-orange-100 text-orange-700', metric: 'Supplier OTIF %', conditionOperator: '<=', conditionValue: 90, action: 'Notification In-App' },
  { id: '3', name: 'Reliquat - Seuil Élevé', badgeText: 'Notification Manager', badgeStyle: 'bg-orange-50 text-orange-600 border border-orange-100', metric: 'Backlog Items', conditionOperator: '>', conditionValue: 50, action: 'Escalade Auto' },
  { id: '4', name: 'Sessions En Attente', badgeText: 'Escalade Auto', badgeStyle: 'bg-amber-100 text-amber-700', metric: 'Pending Sessions', conditionOperator: '>', conditionValue: 30, action: 'Changement de couleur widget' }
];

const WebhookActionConfig: React.FC<{ metadata: Record<string, any>; onChange: (m: Record<string, any>) => void }> = ({ metadata, onChange }) => (
    <div className="md:col-span-2 mt-4 p-4 bg-white border border-slate-200 rounded-lg space-y-3 shadow-sm">
        <h4 className="text-xs font-bold text-slate-500 uppercase">Paramètres Webhook / Slack</h4>
        <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">URL Webhook</label>
            <input type="url" value={metadata.webhookUrl || ''} onChange={e => onChange({ ...metadata, webhookUrl: e.target.value })} className="w-full px-3 py-2 border rounded-lg focus:border-indigo-500 outline-none font-mono text-sm" placeholder="https://hooks.slack.com/services/..." />
        </div>
        <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Payload (JSON)</label>
            <textarea value={metadata.webhookPayload || ''} onChange={e => onChange({ ...metadata, webhookPayload: e.target.value })} className="w-full px-3 py-2 border rounded-lg focus:border-indigo-500 outline-none font-mono text-sm" rows={4} placeholder='{"text": "Alerte KPI atteinte"}'></textarea>
        </div>
    </div>
);

const ColorActionConfig: React.FC<{ metadata: Record<string, any>; onChange: (m: Record<string, any>) => void }> = ({ metadata, onChange }) => (
    <div className="md:col-span-2 mt-4 p-4 bg-white border border-slate-200 rounded-lg space-y-3 shadow-sm">
        <h4 className="text-xs font-bold text-slate-500 uppercase">Changement de couleur widget</h4>
        <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Couleur cible</label>
            <div className="flex gap-4">
                <button type="button" onClick={() => onChange({ ...metadata, targetColor: 'bg-rose-500' })} className={`w-8 h-8 rounded-full bg-rose-500 ${metadata.targetColor === 'bg-rose-500' ? 'ring-4 ring-offset-2 ring-rose-500' : 'hover:scale-110 transition-transform'}`}></button>
                <button type="button" onClick={() => onChange({ ...metadata, targetColor: 'bg-orange-500' })} className={`w-8 h-8 rounded-full bg-orange-500 ${metadata.targetColor === 'bg-orange-500' ? 'ring-4 ring-offset-2 ring-orange-500' : 'hover:scale-110 transition-transform'}`}></button>
                <button type="button" onClick={() => onChange({ ...metadata, targetColor: 'bg-yellow-400' })} className={`w-8 h-8 rounded-full bg-yellow-400 ${metadata.targetColor === 'bg-yellow-400' ? 'ring-4 ring-offset-2 ring-yellow-400' : 'hover:scale-110 transition-transform'}`}></button>
            </div>
        </div>
    </div>
);

const EmailActionConfig: React.FC<{ metadata: Record<string, any>; onChange: (m: Record<string, any>) => void }> = ({ metadata, onChange }) => (
    <div className="md:col-span-2 mt-4 p-4 bg-white border border-slate-200 rounded-lg space-y-3 shadow-sm">
        <h4 className="text-xs font-bold text-slate-500 uppercase">Paramètres Email Automatique</h4>
        <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Destinataire</label>
            <input type="email" value={metadata.emailTo || ''} onChange={e => onChange({ ...metadata, emailTo: e.target.value })} className="w-full px-3 py-2 border rounded-lg focus:border-indigo-500 outline-none" placeholder="manager@entreprise.com" />
        </div>
        <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Objet</label>
            <input type="text" value={metadata.emailSubject || ''} onChange={e => onChange({ ...metadata, emailSubject: e.target.value })} className="w-full px-3 py-2 border rounded-lg focus:border-indigo-500 outline-none" placeholder="Alerte KPI critique atteinte" />
        </div>
        <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Message</label>
            <textarea value={metadata.emailMessage || ''} onChange={e => onChange({ ...metadata, emailMessage: e.target.value })} className="w-full px-3 py-2 border rounded-lg focus:border-indigo-500 outline-none" rows={3} placeholder="Le seuil a été détecté..."></textarea>
        </div>
    </div>
);

export const ConfigurationScreen: React.FC<ConfigurationScreenProps> = ({ rights, setRights, users, setUsers }) => {
  const { systemConfig, setSystemConfig, userRole, hasRight } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<ConfigTab>('Paramètres Système');
  const [isSaving, setIsSaving] = useState(false);

  // KPI Management State
  const [kpiThresholds, setKpiThresholds] = useState<KPIThreshold[]>(DEFAULT_KPIS);
  const [showKpiForm, setShowKpiForm] = useState(false);
  const [editingKpiId, setEditingKpiId] = useState<string | null>(null);
  const [kpiForm, setKpiForm] = useState<Partial<KPIThreshold>>({});

  
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<Role>('Magasinier');
  
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editRole, setEditRole] = useState<Role>('Magasinier');

  const tabRights: Record<ConfigTab, string> = {
    'Droits d\'Accès': 'access_settings',
    'Gestion KPI': 'manage_kpis',
    'Paramètres Système': 'system_config',
    'Utilisateurs': 'manage_users',
    'Préparation': 'access_settings',
  };
  const allowedTabs = (Object.keys(tabRights) as ConfigTab[]).filter(t => hasRight(tabRights[t]));

  const [receptionTime, setReceptionTime] = useState(15); // in minutes
  const [receptionPrefix, setReceptionPrefix] = useState(systemConfig.receptionPrefix);
  const [deliveryPrefix, setDeliveryPrefix] = useState(systemConfig.deliveryPrefix || 'BL');
  const [kpiVis, setKpiVis] = useState(() => systemConfig.kpiVisibility || { progression: true, anomalies: true, speed: true, efficiency: true });
  const [localCustomKpis, setLocalCustomKpis] = useState(systemConfig.customKpis || []);

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim() || !newPassword.trim()) return;
    
    setIsSaving(true);
    try {
      await api.users.create({ username: newUsername, password: newPassword, role: newRole });
      setNewUsername('');
      setNewPassword('');
      // Refresh user list
      const userList = await api.users.list();
      setUsers(userList.map(u => ({ id: u.id, username: u.username, role: u.role })));
    } catch (err: any) {
      toast(err.message || 'Erreur lors de la création', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const removeUser = async (id: string) => {
    const user = users.find(u => u.id === id);
    if (user?.role === 'Administrateur') {
      toast("Impossible de supprimer un compte Administrateur.", 'warning');
      return;
    }
    if (!confirm(`Supprimer l'utilisateur ${user?.username} ?`)) return;
    
    setIsSaving(true);
    try {
      await api.users.delete(id);
      const userList = await api.users.list();
      setUsers(userList.map(u => ({ id: u.id, username: u.username, role: u.role })));
    } catch (err: any) {
      toast(err.message || 'Erreur lors de la suppression', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const startEditUser = (user: UserConfig) => {
    setEditingUserId(user.id);
    setEditUsername(user.username);
    setEditPassword('');
    setEditRole(user.role);
  };

  const saveEditUser = async () => {
    if (!editUsername.trim() || !editingUserId) return;
    
    setIsSaving(true);
    try {
      await api.users.update(editingUserId, { 
        username: editUsername, 
        role: editRole,
        ...(editPassword && { password: editPassword })
      });
      const userList = await api.users.list();
      setUsers(userList.map(u => ({ id: u.id, username: u.username, role: u.role })));
      setEditingUserId(null);
    } catch (err: any) {
      toast(err.message || 'Erreur lors de la modification', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const toggleRight = (featureId: string, role: Role) => {
    setRights(prev => prev.map(r => {
      if (r.id === featureId) {
        return {
          ...r,
          roles: {
            ...r.roles,
            [role]: !r.roles[role]
          }
        };
      }
      return r;
    }));
  };

  const restoreDefaults = () => {
    setRights(DEFAULT_RIGHTS);
  };

  const handleSaveKpi = () => {
      if (editingKpiId) {
          setKpiThresholds(kpiThresholds.map(k => k.id === editingKpiId ? { ...k, ...kpiForm } as KPIThreshold : k));
      } else {
          setKpiThresholds([...kpiThresholds, { ...kpiForm, id: Date.now().toString(), badgeText: kpiForm.action || 'Custom', badgeStyle: 'bg-indigo-100 text-indigo-700' } as KPIThreshold]);
      }
      setShowKpiForm(false);
      setEditingKpiId(null);
      setKpiForm({});
  };

  const handleEditKpi = (kpi: KPIThreshold) => {
      setEditingKpiId(kpi.id);
      setKpiForm(kpi);
      setShowKpiForm(true);
  };

  const handleDeleteKpi = (id: string) => {
      setKpiThresholds(kpiThresholds.filter(k => k.id !== id));
  };

  const handleSaveSystemConfig = () => {
    let newCounter = systemConfig.receptionCounter;
    if (receptionPrefix !== systemConfig.receptionPrefix) {
        newCounter = 1; // Reset counter if prefix changes
    }
    let newDeliveryCounter = systemConfig.deliveryCounter || 1;
    if (deliveryPrefix !== systemConfig.deliveryPrefix) {
        newDeliveryCounter = 1; // Reset counter if prefix changes
    }
    setSystemConfig({
        ...systemConfig,
        receptionPrefix,
        receptionCounter: newCounter,
        deliveryPrefix,
        deliveryCounter: newDeliveryCounter,
        kpiVisibility: kpiVis,
        customKpis: localCustomKpis
    });
    toast('Paramètres système enregistrés avec succès.', 'success');
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
        <div className="bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden mb-6">
            <div className="p-6 border-b border-slate-100">
                <h1 className="text-xl font-bold text-slate-800 flex items-center gap-2 mb-1">
                    <Settings size={24} className="text-indigo-600" />
                    Administration
                </h1>
                <p className="text-slate-500 text-sm">Gérez les accès et les utilisateurs de l'application.</p>
            </div>
            
            <div className="flex border-b border-slate-200">
                {allowedTabs.map(tab => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`px-6 py-4 text-sm font-bold border-b-2 transition-colors ${
                            activeTab === tab 
                            ? 'border-indigo-600 text-indigo-600 bg-indigo-50/50' 
                            : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                        {tab}
                    </button>
                ))}
            </div>
        </div>

        {activeTab === 'Droits d\'Accès' && hasRight('access_settings') && (
            <section className="bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50 shadow-sm">
                    <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                        <Shield size={18} className="text-indigo-600" />
                        Matrice des Droits (RBAC)
                    </h2>
                    <button onClick={restoreDefaults} className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors">
                        <RefreshCcw size={14} /> Rétablir défauts
                    </button>
                </div>
                
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm text-slate-600">
                        <thead className="bg-white border-b border-slate-200 text-[10px] uppercase font-black text-slate-500 tracking-wider">
                            <tr>
                                <th className="px-6 py-4 border-r border-slate-100">FONCTIONNALITÉ</th>
                                <th className="px-6 py-4 text-center border-r border-slate-100"><span className="text-purple-600 bg-purple-50 px-2 py-1 rounded-full">ADMINISTRATEUR</span></th>
                                <th className="px-6 py-4 text-center border-r border-slate-100"><span className="text-blue-600 bg-blue-50 px-2 py-1 rounded-full">SUPERVISEUR</span></th>
                                <th className="px-6 py-4 text-center border-r border-slate-100"><span className="text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full">MAGASINIER</span></th>
                                <th className="px-6 py-4 text-center"><span className="text-slate-600 bg-slate-100 px-2 py-1 rounded-full">PORTAIL</span></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {rights.map((feature, idx) => (
                                <tr key={feature.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                                    <td className="px-6 py-4 font-bold text-slate-700 border-r border-slate-100">{feature.name}</td>
                                    
                                    {(['Administrateur', 'Superviseur', 'Magasinier', 'Portail'] as Role[]).map(role => (
                                        <td key={`${feature.id}-${role}`} className="px-6 py-4 text-center border-r border-slate-100 last:border-r-0">
                                            <button 
                                                onClick={() => toggleRight(feature.id, role)}
                                                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                                                    feature.roles[role] 
                                                        ? (role === 'Administrateur' || role === 'Superviseur' ? 'bg-blue-600' : role === 'Magasinier' ? 'bg-emerald-500' : 'bg-slate-400') 
                                                        : 'bg-slate-200'
                                                }`}
                                            >
                                                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${feature.roles[role] ? 'translate-x-6' : 'translate-x-1'}`} />
                                            </button>
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        )}

        {activeTab === 'Utilisateurs' && hasRight('manage_users') && (
            <section className="bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex items-center gap-2 bg-slate-50">
                    <Users size={20} className="text-indigo-600" />
                    <h2 className="text-lg font-bold text-slate-800">Gestion des Utilisateurs</h2>
                </div>
                
                <div className="p-6">
                    <form onSubmit={handleAddUser} className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-8 space-y-4">
                        <h3 className="font-bold text-slate-700 text-sm mb-2 flex items-center gap-2">
                        <Plus size={16} className="text-indigo-600"/>
                        Ajouter un Utilisateur
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Identifiant</label>
                            <input 
                            type="text" 
                            value={newUsername}
                            onChange={e => setNewUsername(e.target.value)}
                            className="w-full px-4 py-2 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                            placeholder="Nom d'utilisateur"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Mot de passe</label>
                            <input 
                            type="password" 
                            value={newPassword}
                            onChange={e => setNewPassword(e.target.value)}
                            className="w-full px-4 py-2 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                            placeholder="••••••••"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Rôle</label>
                            <select 
                            value={newRole}
                            onChange={e => setNewRole(e.target.value as Role)}
                            className="w-full px-4 py-2 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                            >
                            <option value="Magasinier">Magasinier</option>
                            <option value="Superviseur">Superviseur</option>
                            <option value="Administrateur">Administrateur</option>
                            </select>
                        </div>
                        </div>

                        <div className="flex justify-end pt-2">
                            <button 
                                type="submit"
                                disabled={!newUsername.trim() || !newPassword.trim() || isSaving}
                                className="px-6 py-2 bg-indigo-600 text-white font-bold rounded-lg shadow-md hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                            >
                                {isSaving ? 'Enregistrement...' : 'Ajouter le compte'}
                            </button>
                        </div>
                    </form>

                    <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                        <table className="w-full text-left text-sm text-slate-600">
                        <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-bold">
                            <tr>
                            <th className="px-4 py-3">Utilisateur</th>
                            <th className="px-4 py-3">Rôle Assigné</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {users.map(u => (
                            <tr key={u.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                                {editingUserId === u.id ? (
                                    <>
                                        <td className="px-4 py-4 space-y-2">
                                            <input 
                                                type="text" 
                                                value={editUsername} 
                                                onChange={(e) => setEditUsername(e.target.value)} 
                                                className="w-full px-2 py-1 bg-white border border-slate-200 rounded focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                                                placeholder="Nom d'utilisateur"
                                            />
                                            <div className="flex items-center gap-2">
                                                <input 
                                                    type="password" 
                                                    value={editPassword} 
                                                    onChange={(e) => setEditPassword(e.target.value)} 
                                                    className="flex-1 px-2 py-1 bg-white border border-slate-200 rounded focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                                                    placeholder="Nouveau mot de passe"
                                                />
                                                {editPassword && (
                                                    <span className="text-[10px] text-emerald-600 font-bold whitespace-nowrap">Modifié</span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-4 py-4">
                                            <select 
                                                value={editRole} 
                                                onChange={(e) => setEditRole(e.target.value as Role)} 
                                                className="w-full px-2 py-1 bg-white border border-slate-200 rounded focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                                            >
                                                <option value="Magasinier">Magasinier</option>
                                                <option value="Superviseur">Superviseur</option>
                                                <option value="Administrateur">Administrateur</option>
                                            </select>
                                        </td>
                                        <td className="px-4 py-4 text-right space-x-1">
                                            <button 
                                                onClick={saveEditUser}
                                                disabled={isSaving}
                                                className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors inline-block disabled:opacity-50"
                                                title="Sauvegarder"
                                            >
                                                <Save size={18} />
                                            </button>
                                            <button 
                                                onClick={() => setEditingUserId(null)}
                                                className="p-2 text-slate-400 hover:bg-slate-100 rounded-lg transition-colors inline-block"
                                                title="Annuler"
                                            >
                                                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                                            </button>
                                        </td>
                                    </>
                                ) : (
                                    <>
                                        <td className="px-4 py-4 font-medium text-slate-800">
                                        {u.username}
                                        </td>
                                        <td className="px-4 py-4">
                                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${
                                            u.role === 'Administrateur' ? 'bg-purple-100 text-purple-700' :
                                            u.role === 'Superviseur' ? 'bg-blue-100 text-blue-700' :
                                            u.role === 'Portail' ? 'bg-slate-100 text-slate-700' :
                                            'bg-emerald-100 text-emerald-700'
                                        }`}>
                                            {u.role === 'Administrateur' && <Key size={12} className="mr-1" />}
                                            {u.role === 'Superviseur' && <Shield size={12} className="mr-1" />}
                                            {u.role.toUpperCase()}
                                        </span>
                                        </td>
                                        <td className="px-4 py-4 text-right">
                                            <div className="flex items-center justify-end gap-1">
                                                <button 
                                                    onClick={() => startEditUser(u)}
                                                    className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                                                    title="Modifier le compte"
                                                >
                                                    <Edit size={18} />
                                                </button>
                                                <button 
                                                    onClick={() => { startEditUser(u); setEditPassword(''); }}
                                                    className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                                                    title="Changer le mot de passe"
                                                >
                                                    <Key size={18} />
                                                </button>
                                                <button 
                                                    onClick={() => removeUser(u.id)}
                                                    disabled={isSaving}
                                                    className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors disabled:opacity-50"
                                                    title="Supprimer le compte"
                                                >
                                                    <Trash2 size={18} />
                                                </button>
                                            </div>
                                        </td>
                                    </>
                                )}
                            </tr>
                            ))}
                        </tbody>
                        </table>
                    </div>
                </div>
            </section>
        )}

        {activeTab === 'Paramètres Système' && hasRight('system_config') && (
            <section className="bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex items-center gap-2 bg-slate-50">
                    <Clock size={20} className="text-indigo-600" />
                    <h2 className="text-lg font-bold text-slate-800">Paramètres Opérationnels & Système</h2>
                </div>
                <div className="p-6 space-y-8">
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    
                    <div className="bg-slate-50 p-5 rounded-xl border border-slate-200">
                        <label className="block text-sm font-bold text-slate-800 mb-3">Radical de Numérotation (Bon de Réception)</label>
                        <div className="flex items-center gap-3">
                        <input 
                            type="text"
                            value={receptionPrefix}
                            onChange={e => setReceptionPrefix(e.target.value.toUpperCase())}
                            className="w-full max-w-[200px] px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-slate-700 shadow-sm uppercase placeholder:normal-case"
                            placeholder="Ex: BR"
                        />
                        </div>
                        <p className="text-xs text-slate-500 mt-2">Définit le préfixe utilisé pour générer les numéros de réception (ex: BR-0001). <span className="font-bold text-rose-500">Changer ce radical réinitialisera le compteur à 1.</span></p>
                        <p className="text-xs text-slate-500 mt-1 font-mono bg-slate-200 inline-block px-1 rounded">Dernier compteur : {systemConfig.receptionCounter}</p>
                    </div>

                    <div className="bg-slate-50 p-5 rounded-xl border border-slate-200">
                        <label className="block text-sm font-bold text-slate-800 mb-3">Radical de Numérotation (Bon de Livraison)</label>
                        <div className="flex items-center gap-3">
                        <input 
                            type="text"
                            value={deliveryPrefix}
                            onChange={e => setDeliveryPrefix(e.target.value.toUpperCase())}
                            className="w-full max-w-[200px] px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-slate-700 shadow-sm uppercase placeholder:normal-case"
                            placeholder="Ex: BL"
                        />
                        </div>
                        <p className="text-xs text-slate-500 mt-2">Définit le préfixe utilisé pour générer les numéros de livraison (ex: BL-0001). <span className="font-bold text-rose-500">Changer ce radical réinitialisera le compteur à 1.</span></p>
                        <p className="text-xs text-slate-500 mt-1 font-mono bg-slate-200 inline-block px-1 rounded">Dernier compteur : {systemConfig.deliveryCounter || 1}</p>
                    </div>

                    <div className="bg-slate-50 p-5 rounded-xl border border-slate-200">
                        <label className="block text-sm font-bold text-slate-800 mb-3">Temps d'Opération Standard</label>
                        <div className="flex items-center gap-3">
                        <input 
                            type="number"
                            value={receptionTime}
                            onChange={e => setReceptionTime(parseInt(e.target.value) || 0)}
                            className="w-24 px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-right font-bold text-slate-700 shadow-sm"
                        />
                        <span className="text-slate-600 text-sm font-medium">minutes par pièce/palette</span>
                        </div>
                        <p className="text-xs text-slate-500 mt-2">Définit le temps moyen alloué pour réceptionner ou expédier une unité (utilisé pour les calculs d'efficacité).</p>
                    </div>

                    <div className="bg-slate-50 p-5 rounded-xl border border-slate-200">
                        <label className="block text-sm font-bold text-slate-800 mb-4">Visibilité des KPIs au Tableau de Bord et Réception</label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <label className="flex items-center gap-3 p-3 bg-white border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50 transition-colors">
                                <input 
                                    type="checkbox" 
                                    checked={kpiVis.progression !== false}
                                    onChange={(e) => setKpiVis({...kpiVis, progression: e.target.checked})}
                                    className="w-5 h-5 text-indigo-600 rounded bg-slate-100 border-slate-300 focus:ring-indigo-500 cursor-pointer"
                                />
                                <div>
                                    <span className="block text-sm font-bold text-slate-700">Taux de Progression</span>
                                    <span className="block text-xs text-slate-500">Affiche la barre de progression des articles.</span>
                                </div>
                            </label>
                            
                            <label className="flex items-center gap-3 p-3 bg-white border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50 transition-colors">
                                <input 
                                    type="checkbox" 
                                    checked={kpiVis.anomalies !== false}
                                    onChange={(e) => setKpiVis({...kpiVis, anomalies: e.target.checked})}
                                    className="w-5 h-5 text-indigo-600 rounded bg-slate-100 border-slate-300 focus:ring-indigo-500 cursor-pointer"
                                />
                                <div>
                                    <span className="block text-sm font-bold text-slate-700">Taux d'Anomalies</span>
                                    <span className="block text-xs text-slate-500">Affiche les écarts et litiges en temps réel.</span>
                                </div>
                            </label>
                            
                            {localCustomKpis.map((kpi) => (
                                <label key={kpi.id} className="flex items-center justify-between gap-3 p-3 bg-indigo-50 border border-indigo-200 rounded-lg cursor-pointer hover:bg-indigo-100 transition-colors">
                                    <div className="flex items-center gap-3">
                                        <input 
                                            type="checkbox" 
                                            checked={kpi.isVisible !== false}
                                            onChange={(e) => setLocalCustomKpis(localCustomKpis.map(k => k.id === kpi.id ? {...k, isVisible: e.target.checked} : k))}
                                            className="w-5 h-5 text-indigo-600 rounded bg-white border-indigo-300 focus:ring-indigo-500 cursor-pointer"
                                        />
                                        <div>
                                            <span className="block text-sm font-bold text-indigo-900">{kpi.name} <span className="ml-1 text-[10px] uppercase font-bold text-indigo-500 bg-white px-1.5 py-0.5 rounded border border-indigo-200 border-dashed">Custom</span></span>
                                            <span className="block text-xs text-indigo-700/70 font-mono mt-0.5 truncate max-w-[200px]" title={kpi.formula}>{kpi.formula}</span>
                                        </div>
                                    </div>
                                    <button 
                                        type="button"
                                        onClick={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setLocalCustomKpis(localCustomKpis.filter(k => k.id !== kpi.id));
                                        }}
                                        className="p-1.5 text-rose-500 hover:bg-rose-100 rounded-md transition-colors"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </label>
                            ))}
                        </div>
                    </div>

                    </div>

                    <div className="flex justify-end pt-4 border-t border-slate-100">
                    <button onClick={handleSaveSystemConfig} className="px-6 py-2.5 bg-indigo-600 text-white font-bold rounded-xl shadow-lg shadow-indigo-200 hover:bg-indigo-700 hover:-translate-y-0.5 transition-all flex items-center gap-2 border border-indigo-500">
                        <Save size={18} /> Sauvegarder les paramètres
                    </button>
                    </div>
                </div>
            </section>
        )}

        {activeTab === 'Gestion KPI' && hasRight('manage_kpis') && (
            <section className="bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                    <div className="flex items-center gap-2">
                        <svg className="w-5 h-5 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 8v8m-4-5v5m-4-2v2m-2 4h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                        <h2 className="text-lg font-bold text-slate-800">Configuration des Seuils KPI</h2>
                    </div>
                    <button onClick={() => { setEditingKpiId(null); setKpiForm({}); setShowKpiForm(true); }} className="flex items-center gap-1.5 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 px-4 py-2 rounded-lg transition-colors shadow-sm">
                        <Plus size={16} /> Créer un Seuil
                    </button>
                </div>
                
                <div className="p-6 space-y-6">
                    {/* Add/Edit Form */}
                    {showKpiForm && (
                        <div className="bg-slate-50 border border-indigo-100 rounded-xl p-5 mb-6">
                            <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
                                <Plus size={16} className="text-indigo-600" />
                                {editingKpiId ? 'Modifier le Seuil' : 'Nouveau Seuil'}
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nom du Seuil</label>
                                    <input type="text" value={kpiForm.name || ''} onChange={e => setKpiForm({...kpiForm, name: e.target.value})} className="w-full px-3 py-2 border rounded-lg outline-none focus:border-indigo-500" placeholder="Ex: OTIF % - Critique" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Métrique</label>
                                    <select value={kpiForm.metric || ''} onChange={e => setKpiForm({...kpiForm, metric: e.target.value})} className="w-full px-3 py-2 border rounded-lg outline-none focus:border-indigo-500 bg-white">
                                        <option value="">Sélectionnez un KPI</option>
                                        <optgroup label="KPIs standards">
                                            <option value="Supplier OTIF %">Supplier OTIF %</option>
                                            <option value="Backlog Items">Backlog Items</option>
                                            <option value="Pending Sessions">Pending Sessions</option>
                                        </optgroup>
                                        {localCustomKpis.length > 0 && (
                                            <optgroup label="KPIs personnalisés">
                                                {localCustomKpis.map(k => (
                                                    <option key={k.id} value={k.name}>{k.name}</option>
                                                ))}
                                            </optgroup>
                                        )}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Condition</label>
                                    <div className="flex gap-2">
                                        <select value={kpiForm.conditionOperator || '>'} onChange={e => setKpiForm({...kpiForm, conditionOperator: e.target.value})} className="w-1/3 px-3 py-2 border rounded-lg outline-none focus:border-indigo-500 bg-white">
                                            <option value=">">&gt;</option>
                                            <option value="<">&lt;</option>
                                            <option value="=">=</option>
                                            <option value=">=">&gt;=</option>
                                            <option value="<=">&lt;=</option>
                                        </select>
                                        <input type="number" value={kpiForm.conditionValue ?? ''} onChange={e => setKpiForm({...kpiForm, conditionValue: parseFloat(e.target.value)})} className="w-2/3 px-3 py-2 border rounded-lg outline-none focus:border-indigo-500" placeholder="Valeur" />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Type d'Action (Déclenchée)</label>
                                    <select value={kpiForm.action || ''} onChange={e => setKpiForm({...kpiForm, action: e.target.value, badgeText: e.target.value})} className="w-full px-3 py-2 border rounded-lg outline-none focus:border-indigo-500 bg-white">
                                        <option value="">Sélectionnez une action</option>
                                        <option value="Notification In-App">Notification In-App</option>
                                        <option value="Notification Manager">Notification Manager</option>
                                        <option value="Email Automatique">Email Automatique</option>
                                        <option value="Webhook/Slack">Webhook / API Trigger (Slack, Teams)</option>
                                        <option value="Escalade Auto">Escalade Automatique</option>
                                        <option value="Création de Ticket">Création de Ticket/Tâche</option>
                                        <option value="Changement de couleur widget">Changement de couleur du widget</option>
                                        <option value="Alerte Critique">Alerte Critique</option>
                                        <option value="Avertissement">Avertissement</option>
                                    </select>
                                </div>
                                {kpiForm.action === 'Email Automatique' && (
                                    <EmailActionConfig metadata={kpiForm.actionMetadata || {}} onChange={(m) => setKpiForm({...kpiForm, actionMetadata: m})} />
                                )}
                                {kpiForm.action === 'Changement de couleur widget' && (
                                    <ColorActionConfig metadata={kpiForm.actionMetadata || {}} onChange={(m) => setKpiForm({...kpiForm, actionMetadata: m})} />
                                )}
                                {kpiForm.action === 'Webhook/Slack' && (
                                    <WebhookActionConfig metadata={kpiForm.actionMetadata || {}} onChange={(m) => setKpiForm({...kpiForm, actionMetadata: m})} />
                                )}
                            </div>
                            <div className="flex justify-end gap-2 mt-4">
                                <button onClick={() => setShowKpiForm(false)} className="px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 rounded-lg">Annuler</button>
                                <button onClick={handleSaveKpi} disabled={!kpiForm.name || !kpiForm.metric || !kpiForm.action} className="px-4 py-2 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-50 transition-colors">Sauvegarder</button>
                            </div>
                        </div>
                    )}

                    {/* List of Configured Thresholds */}
                    <div className="space-y-4">
                        {kpiThresholds.map((kpi) => (
                            <div key={kpi.id} className="border border-slate-200 rounded-xl p-4 flex items-center justify-between hover:shadow-md transition-shadow bg-white">
                                <div className="grid grid-cols-3 w-full gap-4 items-center">
                                    <div>
                                        <div className="flex items-center gap-2 mb-1">
                                            <h3 className="font-bold text-slate-800">{kpi.name}</h3>
                                            <span className={`${kpi.badgeStyle} text-[10px] uppercase font-black px-2 py-0.5 rounded-full`}>{kpi.badgeText}</span>
                                        </div>
                                        <p className="text-xs text-slate-500">Métrique: {kpi.metric}</p>
                                    </div>
                                    <div className="text-sm font-medium text-slate-600">
                                        <span className="text-slate-400 text-xs block mb-1">Condition:</span>
                                        <span className="bg-indigo-50 text-indigo-700 px-2 py-1 rounded font-mono font-bold">{kpi.conditionOperator || kpi.condition?.split(' ')[0]} {kpi.conditionValue ?? kpi.condition?.split(' ')[1]}</span>
                                    </div>
                                    <div className="text-sm font-medium text-slate-600">
                                        <span className="text-slate-400 text-xs block mb-1">Action Déclenchée:</span>
                                        {kpi.action}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 border-l border-slate-100 pl-4">
                                    <button onClick={() => handleEditKpi(kpi)} className="p-1.5 text-blue-500 hover:bg-blue-50 rounded"><Edit size={16} /></button>
                                    <button onClick={() => handleDeleteKpi(kpi.id)} className="p-1.5 text-rose-500 hover:bg-rose-50 rounded"><Trash2 size={16} /></button>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Formula Builder */}
                    <FormulaBuilder onSave={(name, type, formula) => {
                        setLocalCustomKpis([...localCustomKpis, { id: Date.now().toString(), name, type, formula, isVisible: true }]);
                    }} />

                    {/* Widget Builder */}
                    <WidgetBuilder />
                </div>
            </section>
        )}

        {activeTab === 'Préparation' && hasRight('access_settings') && (
            <section className="bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex items-center gap-2 bg-slate-50">
                    <Settings size={20} className="text-indigo-600" />
                    <h2 className="text-lg font-bold text-slate-800">Module de Préparation (OptiPick)</h2>
                </div>
                <div className="p-6">
                    <PreparationSettingsSection platformRole={userRole} />
                </div>
            </section>
        )}

    </div>
  );
};

export default ConfigurationScreen;

