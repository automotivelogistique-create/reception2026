import React, { useState } from 'react';
import { UserRole, PermissionConfig, User, GlobalSettings } from '../types';
import { Shield, RotateCcw, Lock, UserCog, Users, Sliders, CalendarDays, Factory, Plus, Trash2, Edit2, LayoutDashboard, CheckSquare, Trophy, Zap, Target, Activity, Wifi } from 'lucide-react';
import { UserManagement } from './UserManagement';

interface SettingsProps {
  currentRole: UserRole;
  currentUser: User;
  permissions: Record<UserRole, PermissionConfig>;
  onUpdatePermissions: (role: UserRole, key: keyof PermissionConfig, value: boolean) => void;
  onResetDefaults: () => void;
  users: User[];
  onAddUser: (user: Omit<User, 'id'>) => void;
  onDeleteUser: (id: string) => void;
  onResetPassword: (id: string, newPass: string) => void;
  globalSettings: GlobalSettings;
  onUpdateGlobalSettings: (settings: GlobalSettings) => void;
  serverUrl?: string;
  onUpdateServerUrl?: (url: string) => void;
}

export const Settings: React.FC<SettingsProps> = ({ 
  currentRole, 
  currentUser,
  permissions, 
  onUpdatePermissions, 
  onResetDefaults,
  users,
  onAddUser,
  onDeleteUser,
  onResetPassword,
  globalSettings,
  onUpdateGlobalSettings,
  serverUrl = '',
  onUpdateServerUrl
}) => {
  const [activeTab, setActiveTab] = useState<'permissions' | 'users' | 'config'>('config');
  const [newUap, setNewUap] = useState('');
  const [serverUrlInput, setServerUrlInput] = useState(serverUrl);
  const [connectionTest, setConnectionTest] = useState<{ status: 'testing' | 'ok' | 'error'; message: string } | null>(null);

  const permissionLabels: Record<keyof PermissionConfig, string> = {
    canImport: "Importer des fichiers (Excel)",
    canDeleteOrder: "Annuler / Archiver des Ordres",
    canEditOrderDetails: "Mode Édition (Modifier Qtés/Lignes)",
    canBlockOrder: "Bloquer / Débloquer des Ordres",
    canManageShortages: "Gérer les Manquants (Traiter/Archiver)",
    canResetReceptions: "Réinitialiser Réceptions Hebdo",
    canResetPreparation: "Réinitialiser Préparation OF",
    canExportData: "Exporter les données (PDF/Excel)",
    canDeliverOrder: "Livrer / Retour Stock",
    canAccessSettings: "Accès Paramètres & Droits"
  };

  const roles: { id: UserRole; label: string; color: string }[] = [
    { id: 'admin', label: 'Administrateur', color: 'text-purple-600 bg-purple-50' },
    { id: 'supervisor', label: 'Superviseur', color: 'text-blue-600 bg-blue-50' },
    { id: 'warehouse', label: 'Magasinier', color: 'text-green-600 bg-green-50' },
    { id: 'portal', label: 'Portail', color: 'text-gray-600 bg-gray-50' },
  ];

  const handleAddUap = () => {
      const val = newUap.trim();
      if (val && !globalSettings.uapList.includes(val)) {
          onUpdateGlobalSettings({
              ...globalSettings,
              uapList: [...(globalSettings.uapList || []), val]
          });
          setNewUap('');
      }
  };

  const handleDeleteUap = (val: string) => {
      onUpdateGlobalSettings({
          ...globalSettings,
          uapList: globalSettings.uapList.filter(u => u !== val)
      });
  };

  const toggleKPI = (key: keyof GlobalSettings) => {
    onUpdateGlobalSettings({
      ...globalSettings,
      [key]: !globalSettings[key]
    });
  };

  return (
    <div className="max-w-5xl mx-auto p-6 animate-in fade-in duration-300">
      
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <UserCog className="h-8 w-8 text-slate-700" />
              Administration
            </h2>
            <p className="text-gray-500 mt-1">Gérez les accès et les utilisateurs de l'application.</p>
          </div>
        </div>
        <div className="flex gap-4 mt-6 border-b border-gray-200">
            <button onClick={() => setActiveTab('config')} className={`pb-2 px-4 text-sm font-bold transition-colors border-b-2 ${activeTab === 'config' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>Configuration</button>
            <button onClick={() => setActiveTab('permissions')} className={`pb-2 px-4 text-sm font-bold transition-colors border-b-2 ${activeTab === 'permissions' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>Droits d'Accès</button>
            <button onClick={() => setActiveTab('users')} className={`pb-2 px-4 text-sm font-bold transition-colors border-b-2 ${activeTab === 'users' ? 'border-green-600 text-green-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>Utilisateurs</button>
        </div>
      </div>

      {activeTab === 'config' && (
          <div className="space-y-6 animate-in fade-in slide-in-from-left-4">

              {/* Connection au serveur */}
              <div className="bg-white rounded-xl shadow-lg border border-yellow-200 overflow-hidden">
                  <div className="p-6 border-b border-yellow-100 bg-yellow-50">
                      <h3 className="font-bold text-gray-800 flex items-center gap-2">
                          <Wifi className="h-5 w-5 text-yellow-600" />
                          Connexion au Serveur (APK Mobile)
                      </h3>
                  </div>
                  <div className="p-6">
                      <p className="text-xs text-gray-500 mb-4">
                          Sur l'APK, l'application doit se connecter a votre PC en WiFi. 
                          Entrez l'adresse IP du PC suivie du port (ex: <code className="bg-gray-100 px-1 rounded">http://192.168.1.100:3025</code>).
                          Laissez vide pour utiliser <code className="bg-gray-100 px-1 rounded">/api</code> (test local uniquement).
                      </p>
                      <div className="flex gap-2">
                          <input
                              type="url"
                              value={serverUrlInput}
                              onChange={(e) => setServerUrlInput(e.target.value)}
                              placeholder="http://192.168.1.100:3025"
                              className="flex-1 border border-gray-300 rounded-lg px-4 py-3 text-sm focus:ring-2 focus:ring-yellow-500 outline-none"
                          />
                          <button
                              onClick={() => {
                                  if (onUpdateServerUrl) {
                                      onUpdateServerUrl(serverUrlInput);
                                  }
                              }}
                              className="bg-yellow-600 hover:bg-yellow-700 text-white px-4 py-3 rounded-lg text-sm font-bold transition-colors whitespace-nowrap"
                          >
                              Appliquer
                          </button>
                          <button
                              onClick={async () => {
                                  const testUrl = serverUrlInput || '/api';
                                  setConnectionTest({ status: 'testing', message: 'Test en cours...' });
                                  const baseUrl = testUrl.startsWith('http') ? testUrl.replace(/\/+$/, '') + '/api' : testUrl;
                                  try {
                                      const res = await fetch(baseUrl + '/sync');
                                      if (res.ok) {
                                          const data = await res.json();
                                          const orderCount = data.orders?.length || 0;
                                          const userCount = data.users?.filter((u:any) => !u.id?.startsWith('fallback-')).length || 0;
                                          setConnectionTest({ status: 'ok', message: 'Connexion OK ! ' + orderCount + ' OFs, ' + userCount + ' utilisateurs' });
                                      } else {
                                          setConnectionTest({ status: 'error', message: 'Erreur HTTP ' + res.status });
                                      }
                                  } catch (e: any) {
                                      setConnectionTest({ status: 'error', message: 'Echec : ' + (e.message || 'Connexion impossible') + '. Verifiez l IP et que le PC est sur le meme WiFi.' });
                                  }
                              }}
                              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-3 rounded-lg text-sm font-bold transition-colors whitespace-nowrap"
                          >
                              {connectionTest?.status === 'testing' ? '...' : 'Tester'}
                          </button>
                          <button
                              onClick={() => {
                                  const defaultUrl = '/api';
                                  setServerUrlInput(defaultUrl);
                                  if (onUpdateServerUrl) onUpdateServerUrl(defaultUrl);
                                  setConnectionTest(null);
                              }}
                              className="bg-gray-200 hover:bg-gray-300 text-gray-700 px-4 py-3 rounded-lg text-sm font-medium transition-colors whitespace-nowrap"
                          >
                              Reinit
                          </button>
                      </div>
                      {connectionTest && (
                          <div className={'mt-3 px-3 py-2 rounded-lg text-xs font-medium ' + (
                              connectionTest.status === 'testing' ? 'bg-blue-50 text-blue-700' :
                              connectionTest.status === 'ok' ? 'bg-green-50 text-green-700' :
                              'bg-red-50 text-red-700'
                          )}>
                              {connectionTest.message}
                          </div>
                      )}
                      {serverUrl && serverUrl !== '/api' && !connectionTest && (
                          <div className="mt-3 flex items-center gap-2 text-xs font-medium">
                              <div className="w-2 h-2 rounded-full bg-green-500"></div>
                              <span className="text-green-700">URL active : <code className="bg-green-100 px-1 rounded">{serverUrl}</code></span>
                          </div>
                      )}
                  </div></div>

              {/* Dashboard Visibility Indicators */}
              <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
                  <div className="p-6 border-b border-gray-100 bg-gray-50">
                      <h3 className="font-bold text-gray-800 flex items-center gap-2">
                          <LayoutDashboard className="h-5 w-5 text-indigo-600" />
                          Affichage Dashboard (Indicateurs Performance)
                      </h3>
                  </div>
                  <div className="p-6 space-y-4">
                      <p className="text-xs text-gray-500 mb-4">Activez les indicateurs que vous souhaitez voir s'afficher sur le tableau de bord principal.</p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {[
                          { key: 'showScoreGlobal', label: 'Score Global', icon: Trophy, color: 'text-indigo-600' },
                          { key: 'showRapidity', label: 'Rapidité (%)', icon: Zap, color: 'text-emerald-600' },
                          { key: 'showPrecision', label: 'Précision (%)', icon: Target, color: 'text-blue-600' },
                          { key: 'showAttendance', label: 'Assiduité', icon: Users, color: 'text-yellow-600' },
                          { key: 'showCadence', label: 'Cadence (TML)', icon: Activity, color: 'text-purple-600' },
                        ].map((item) => (
                          <div key={item.key} className="flex items-center justify-between p-3 rounded-xl border border-gray-100 bg-gray-50/50 hover:bg-gray-50 transition-colors">
                            <div className="flex items-center gap-3">
                              <div className={`p-2 rounded-lg bg-white shadow-sm ${item.color}`}>
                                <item.icon className="h-4 w-4" />
                              </div>
                              <span className="text-sm font-bold text-gray-700">{item.label}</span>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input 
                                    type="checkbox" 
                                    className="sr-only peer"
                                    checked={!!globalSettings[item.key as keyof GlobalSettings]}
                                    onChange={() => toggleKPI(item.key as keyof GlobalSettings)}
                                />
                                <div className="w-10 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                            </label>
                          </div>
                        ))}
                      </div>
                  </div>
              </div>

              <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
                  <div className="p-6 border-b border-gray-100 bg-gray-50">
                      <h3 className="font-bold text-gray-800 flex items-center gap-2">
                          <Sliders className="h-5 w-5 text-indigo-600" />
                          Paramètres Généraux
                      </h3>
                  </div>
                  <div className="p-6">
                      <div className="max-w-md space-y-4">
                          <div className="space-y-2">
                              <label className="text-sm font-bold text-gray-700 block">Temps par article (matière première)</label>
                              <div className="flex items-center gap-2">
                                  <input type="number" min="0.1" step="0.1" value={globalSettings.timePerLine} onChange={(e) => { const val = parseFloat(e.target.value); if(!isNaN(val) && val > 0) { onUpdateGlobalSettings({ ...globalSettings, timePerLine: val }); } }} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" />
                                  <span className="text-gray-500 text-sm font-medium">min/ligne</span>
                              </div>
                          </div>
                      </div>
                  </div>
              </div>

              <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
                  <div className="p-6 border-b border-gray-100 bg-gray-50">
                      <h3 className="font-bold text-gray-800 flex items-center gap-2">
                          <Factory className="h-5 w-5 text-indigo-600" />
                          Champs Personnalisés (OF)
                      </h3>
                  </div>
                  <div className="p-6 space-y-6">
                      <div className="border-b border-gray-100 pb-4">
                          <div className="flex items-start justify-between mb-3">
                              <div className="flex items-start gap-3">
                                  <div className="p-2 bg-blue-50 rounded-lg text-blue-600"><CalendarDays className="h-5 w-5" /></div>
                                  <div><h4 className="font-bold text-gray-800 text-sm">Champ Date</h4><p className="text-xs text-gray-500 mt-1 max-w-sm">Activer un champ date dans l'en-tête.</p></div>
                              </div>
                              <label className="relative inline-flex items-center cursor-pointer">
                                  <input type="checkbox" className="sr-only peer" checked={globalSettings.enableLaunchDate} onChange={(e) => onUpdateGlobalSettings({ ...globalSettings, enableLaunchDate: e.target.checked })} />
                                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                              </label>
                          </div>
                          {globalSettings.enableLaunchDate && (
                              <div className="ml-12 flex items-center gap-2">
                                  <label className="text-xs font-bold text-gray-600">Nom du champ :</label>
                                  <input type="text" value={globalSettings.launchDateLabel || 'Date de Lancement'} onChange={(e) => onUpdateGlobalSettings({ ...globalSettings, launchDateLabel: e.target.value })} className="border border-gray-300 rounded px-2 py-1 text-sm focus:ring-1 focus:ring-blue-500 outline-none w-48" />
                              </div>
                          )}
                      </div>
                      <div className="flex flex-col gap-4">
                          <div className="flex items-start justify-between">
                              <div className="flex items-start gap-3">
                                  <div className="p-2 bg-purple-50 rounded-lg text-purple-600"><Factory className="h-5 w-5" /></div>
                                  <div><h4 className="font-bold text-gray-800 text-sm">Champ Liste Déroulante (UAP)</h4><p className="text-xs text-gray-500 mt-1 max-w-sm">Activer un champ de regroupement (ex: UAP, Ligne, Chantier).</p></div>
                              </div>
                              <label className="relative inline-flex items-center cursor-pointer">
                                  <input type="checkbox" className="sr-only peer" checked={globalSettings.enableUap} onChange={(e) => onUpdateGlobalSettings({ ...globalSettings, enableUap: e.target.checked })} />
                                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-purple-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
                              </label>
                          </div>
                          {globalSettings.enableUap && (
                              <div className="bg-gray-50 rounded-lg p-4 border border-gray-200 ml-12 animate-in fade-in slide-in-from-top-2">
                                  <div className="flex items-center gap-2 mb-3 pb-3 border-b border-gray-200">
                                      <label className="text-xs font-bold text-gray-600">Nom du champ :</label>
                                      <input type="text" value={globalSettings.uapLabel || 'UAP'} onChange={(e) => onUpdateGlobalSettings({ ...globalSettings, uapLabel: e.target.value })} className="border border-gray-300 rounded px-2 py-1 text-sm focus:ring-1 focus:ring-purple-500 outline-none w-48" />
                                  </div>
                                  <h5 className="text-xs font-bold text-gray-700 uppercase mb-3">Liste des valeurs</h5>
                                  <div className="flex gap-2 mb-3">
                                      <input type="text" placeholder={`Nouvelle valeur...`} value={newUap} onChange={(e) => setNewUap(e.target.value)} className="flex-1 text-sm border-gray-300 rounded-md focus:ring-purple-500 focus:border-purple-500" />
                                      <button onClick={handleAddUap} disabled={!newUap.trim()} className="bg-purple-600 hover:bg-purple-700 text-white px-3 py-1.5 rounded-md text-sm font-medium transition-colors disabled:opacity-50"><Plus className="h-4 w-4" /></button>
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                      {globalSettings.uapList && globalSettings.uapList.length > 0 ? (
                                          globalSettings.uapList.map((uap, idx) => (
                                              <span key={idx} className="bg-white border border-gray-300 text-gray-700 px-2 py-1 rounded text-xs font-medium flex items-center gap-1 group">{uap}<button onClick={() => handleDeleteUap(uap)} className="text-gray-400 hover:text-red-500 p-0.5 rounded-full hover:bg-red-50 transition-colors"><Trash2 className="h-3 w-3" /></button></span>
                                          ))
                                      ) : (
                                          <span className="text-xs text-gray-400 italic">Aucune valeur définie.</span>
                                      )}
                                  </div>
                              </div>
                          )}
                      </div>
                  </div>
              </div>
          </div>
      )}

      {activeTab === 'permissions' && (
          <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden animate-in fade-in slide-in-from-left-4">
            <div className="p-6 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
                <h3 className="font-bold text-gray-800 flex items-center gap-2"><Shield className="h-5 w-5 text-blue-600" />Matrice des Droits (RBAC)</h3>
                <button onClick={() => { if(confirm("Réinitialiser tous les droits aux valeurs par défaut ?")) onResetDefaults(); }} className="text-xs flex items-center gap-1 text-gray-500 hover:text-red-600 transition-colors"><RotateCcw className="h-3 w-3" />Rétablir défauts</button>
            </div>
            <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-white border-b border-gray-200">
                            <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider w-1/3">Fonctionnalité</th>
                            {roles.map(role => (
                                <th key={role.id} className="px-6 py-4 text-center border-l border-gray-100 w-1/6"><span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${role.color}`}>{role.label}</span></th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {(Object.keys(permissionLabels) as Array<keyof PermissionConfig>).map((permKey) => (
                            <tr key={permKey} className="hover:bg-gray-50/50 transition-colors">
                                <td className="px-6 py-4 text-sm font-medium text-gray-700">{permissionLabels[permKey]}</td>
                                {roles.map(role => {
                                    const isEnabled = permissions[role.id][permKey];
                                    const isLocked = role.id === 'admin' && permKey === 'canAccessSettings';
                                    return (
                                        <td key={`${role.id}-${permKey}`} className="px-6 py-4 text-center border-l border-gray-100">
                                            <div className="flex justify-center">
                                                <label className={`relative inline-flex items-center cursor-pointer ${isLocked ? 'opacity-50 cursor-not-allowed' : ''}`}>
                                                    <input type="checkbox" className="sr-only peer" checked={isEnabled} disabled={isLocked} onChange={(e) => onUpdatePermissions(role.id, permKey, e.target.checked)} />
                                                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                                                </label>
                                            </div>
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
          </div>
      )}

      {activeTab === 'users' && (
          <div className="animate-in fade-in slide-in-from-right-4">
              <UserManagement users={users} currentUser={currentUser} onAddUser={onAddUser} onDeleteUser={onDeleteUser} onResetPassword={onResetPassword} />
          </div>
      )}
    </div>
  );
};
