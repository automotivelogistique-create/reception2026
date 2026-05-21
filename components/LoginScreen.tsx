import React, { useState } from 'react';
import { Archive, Lock, User, ArrowRight, Shield } from 'lucide-react';

interface LoginScreenProps {
  onLogin: (username: string, password: string, role: string) => Promise<void>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginRole, setLoginRole] = useState('Superviseur');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password.trim()) {
        setError('Veuillez remplir tous les champs.');
        return;
    }

    setIsSubmitting(true);
    try {
        await onLogin(username, password, loginRole);
    } catch (err: any) {
        setError(err.message || 'Identifiants incorrects');
    } finally {
        setIsSubmitting(false);
    }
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
                Pointage & Controle Qualite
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
              <div className="p-3 bg-rose-50 text-rose-600 text-sm rounded-lg font-medium border border-rose-100 flex items-center justify-center">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-lg shadow-indigo-200 transition-all flex items-center justify-center gap-2 mt-4 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <span>Connexion en cours...</span>
              ) : (
                <>
                  <span>Connexion</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
