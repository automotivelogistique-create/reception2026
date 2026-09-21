import React, { useState, useEffect } from 'react';
import { Archive, Lock, User, ArrowRight, Shield, Settings, Save, X, Server, Wifi } from 'lucide-react';
import { setServerConfig, getServerConfig, getAuthUser, setAuthToken, setAuthUser } from '../services/api';

interface LoginScreenProps {
  onLogin: (username: string, password: string, role: string) => Promise<void>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLogin }) => {
  const [username, setUsername] = useState('Admin');
  const [password, setPassword] = useState('admin');
  const [loginRole, setLoginRole] = useState('Administrateur');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverIp, setServerIp] = useState('');
  const [serverPort] = useState('8080');
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const config = getServerConfig();
    setServerIp(config.ip);
    // Vérifier si déjà connecté
    const token = localStorage.getItem('auth_token');
    const user = getAuthUser();
    if (token && user) {
      setIsConnected(true);
      setUsername(user.username);
      setLoginRole(user.role || 'Administrateur');
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password.trim()) {
        setError('Veuillez remplir tous les champs.');
        return;
    }

    if (!serverIp.trim()) {
        setError('Configurez l\'IP du serveur.');
        return;
    }

    setServerConfig(serverIp.trim(), serverPort);
    setIsSubmitting(true);
    try {
        const result = await onLogin(username, password, loginRole);
        setIsConnected(true);
    } catch (err: any) {
        setError(err.message || 'Identifiants incorrects');
    } finally {
        setIsSubmitting(false);
    }
  };

  const connectAuto = async () => {
    if (!serverIp.trim()) {
        setError('Configurez l\'IP du serveur.');
        return;
    }
    setServerConfig(serverIp.trim(), serverPort);
    // Essayer les comptes par défaut
    const defaultAccounts = [
      { username: 'Admin', password: 'admin', role: 'Administrateur' },
      { username: 'Superviseur', password: '1234', role: 'Superviseur' },
      { username: 'Magasinier', password: '1234', role: 'Magasinier' },
    ];

    setError('Tentative de connexion...');
    for (const acc of defaultAccounts) {
      try {
        await onLogin(acc.username, acc.password, acc.role);
        setUsername(acc.username);
        setLoginRole(acc.role);
        setIsConnected(true);
        setError('Connecté avec le compte: ' + acc.username);
        setTimeout(() => setError(''), 3000);
        return;
      } catch {
        continue;
      }
    }
    setError('Aucun compte par défaut ne fonctionne. Veuillez vérifier l\'IP serveur.');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-100">
        <div className="bg-slate-900 p-8 text-center relative overflow-hidden">
          <div className="relative z-10">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-indigo-600 rounded-xl mb-4 shadow-lg shadow-indigo-900/50">
                <Archive size={32} className="text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white">ReceptionPro</h1>
            <p className="text-slate-400 text-sm mt-2">
                Pointage & Control Qualite
            </p>
          </div>
          <div className="absolute -top-10 -right-10 w-32 h-32 bg-indigo-500/20 rounded-full blur-2xl"></div>
          <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-indigo-500/20 rounded-full blur-2xl"></div>
        </div>

        <div className="flex border-b border-slate-100">
            <div className="flex-1 py-4 text-sm font-semibold text-center text-indigo-600 border-b-2 border-indigo-600 bg-indigo-50/50">
                Connexion
            </div>
        </div>

        <div className="p-8">
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Bouton insertion IP serveur */}
            <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1 flex items-center gap-2">
                  Serveur
                  <button
                    type="button"
                    onClick={() => setShowServerConfig(true)}
                    className="p-1 hover:bg-slate-200 rounded transition-colors"
                  >
                    <Settings size={14} />
                  </button>
                </label>
                <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                        <Server size={18} />
                    </div>
                    <input
                        type="text"
                        value={serverIp}
                        onChange={(e) => setServerIp(e.target.value)}
                        placeholder="IP serveur (ex: 10.0.0.188)"
                        className="block w-full pl-10 pr-3 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-medium text-slate-800"
                        onFocus={(e) => e.target.select()}
                    />
                </div>
                {serverIp && (
                  <div className="mt-1 text-xs text-green-600 flex items-center gap-1">
                    <Wifi size={12} />
                    <span>Serveur: http://{serverIp}:{serverPort}</span>
                  </div>
                )}
            </div>

            <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Identifiant</label>
                <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <User size={18} />
                    </div>
                    <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className="block w-full pl-10 pr-3 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all font-medium text-slate-800"
                        placeholder="Nom d'utilisateur"
                        autoFocus
                    />
                </div>
            </div>
            <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Mot de passe</label>
                <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Lock size={18} />
                    </div>
                    <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="block w-full pl-10 pr-3 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all font-medium text-slate-800"
                        placeholder="••••••••"
                    />
                </div>
            </div>
             <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Role</label>
                <div className="relative">
                     <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Shield size={16} />
                    </div>
                    <select
                        value={loginRole}
                        onChange={(e) => setLoginRole(e.target.value)}
                        className="block w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 appearance-none"
                    >
                        <option value="Magasinier">Magasinier</option>
                        <option value="Superviseur">Superviseur</option>
                        <option value="Administrateur">Administrateur</option>
                    </select>
                </div>
            </div>

            {error && (
              <div className={`p-3 text-sm rounded-lg font-medium border flex items-center justify-center ${
                error.includes('Connecté') || error.includes('success') 
                  ? 'bg-green-50 text-green-600 border-green-100' 
                  : 'bg-rose-50 text-rose-600 border-rose-100'
              }`}>
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || !serverIp.trim()}
              className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-lg shadow-indigo-200 transition-all flex items-center justify-center gap-2 mt-4 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <span>Connexion en cours...</span>
              ) : (
                <>
                  <span>{isConnected ? 'Reconnexion' : 'Connexion'}</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>

            {/* Bouton connexion admin par défaut */}
            <button
              type="button"
              onClick={() => { setUsername('Admin'); setPassword('admin'); setLoginRole('Administrateur'); }}
              className="w-full py-2 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium transition-all flex items-center justify-center gap-2 mt-2 border border-slate-200"
            >
              <Shield size={16} />
              <span>Connexion Admin (Admin / admin)</span>
            </button>

            {/* Bouton connexion auto (essaye tous les comptes) */}
            <button
              type="button"
              onClick={connectAuto}
              disabled={!serverIp.trim() || isSubmitting}
              className="w-full py-2 px-4 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-xl font-medium transition-all flex items-center justify-center gap-2 mt-2 border border-emerald-200 disabled:opacity-50"
            >
              <Wifi size={16} />
              <span>Connexion auto (essaye Admin/Superviseur/Magasinier)</span>
            </button>

            {error && error.includes('fetch') && (
              <div className="mt-2 p-3 bg-amber-50 text-amber-800 text-sm rounded-lg border border-amber-200">
                <p className="font-semibold">Serveur inaccessible</p>
                <p>Vérifiez que le serveur est démarré sur:</p>
                <code className="font-mono bg-amber-100 px-1 rounded">http://{serverIp || 'IP_SERVITEUR'}:{serverPort}</code>
              </div>
            )}
          </form>
        </div>

        {/* Modal Configuration serveur - Simplifiée */}
        {showServerConfig && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
              <div className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                    <Server size={20} />
                    Adresse serveur
                  </h2>
                  <button
                    onClick={() => setShowServerConfig(false)}
                    className="p-1 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    <X size={18} className="text-slate-500" />
                  </button>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Adresse IP</label>
                    <input
                      type="text"
                      value={serverIp}
                      onChange={(e) => setServerIp(e.target.value)}
                      placeholder="ex: 10.0.0.188"
                      className="block w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 font-medium text-slate-800"
                      autoFocus
                    />
                    <p className="text-xs text-slate-500 mt-1">Port: 8080 (fixe)</p>
                  </div>
                </div>
                <div className="flex gap-3 mt-6">
                  <button
                    onClick={() => setShowServerConfig(false)}
                    className="flex-1 py-2 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium"
                  >
                    Annuler
                  </button>
                  <button
                    onClick={() => { setServerConfig(serverIp.trim(), serverPort); setShowServerConfig(false); }}
                    className="flex-1 py-2 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium flex items-center justify-center gap-2"
                  >
                    <Save size={16} />
                    <span>OK</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};