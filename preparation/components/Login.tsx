
import React, { useState } from 'react';
import { Package, LogIn, KeyRound, AlertTriangle, ShieldCheck, X } from 'lucide-react';
import { User } from '../types';

interface LoginProps {
  onLogin: (username: string, password: string) => Promise<boolean>;
  onAdminRecovery: (recoveryKey: string) => Promise<boolean>;
}

export const Login: React.FC<LoginProps> = ({ onLogin, onAdminRecovery }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  const [showRecovery, setShowRecovery] = useState(false);
  const [recoveryKey, setRecoveryKey] = useState('');
  const [recoveryMessage, setRecoveryMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    
    // Simulate network delay for UX
    await new Promise(r => setTimeout(r, 500));
    
    const success = await onLogin(username, password);
    if (!success) {
        setError("Identifiants incorrects.");
        setIsLoading(false);
    }
    // If success, parent component handles redirection/state update
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setRecoveryMessage(null);
      const success = await onAdminRecovery(recoveryKey);
      
      if (success) {
          setRecoveryMessage("Succès ! Le mot de passe Admin a été réinitialisé à : 147852");
          setTimeout(() => {
              setShowRecovery(false);
              setRecoveryMessage(null);
              setUsername('admin');
              setPassword('');
          }, 3000);
      } else {
          setRecoveryMessage("RL10122025");
      }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 relative overflow-hidden">
      
      {/* Background decoration */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0">
          <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-600/20 rounded-full blur-[100px]"></div>
          <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-purple-600/20 rounded-full blur-[100px]"></div>
      </div>

      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden relative z-10">
        <div className="p-8 text-center bg-white border-b border-gray-100">
           <div className="mx-auto bg-blue-600 w-16 h-16 rounded-xl flex items-center justify-center mb-4 shadow-lg shadow-blue-600/30">
             <Package className="h-8 w-8 text-white" />
           </div>
           <h1 className="text-2xl font-bold text-gray-900 tracking-tight">OptiPick</h1>
           <p className="text-gray-500 text-sm mt-1">Gestion de Préparation & Logistique</p>
        </div>

        <div className="p-8 pt-6">
          <form onSubmit={handleSubmit} className="space-y-4">
             {error && (
                 <div className="bg-red-50 text-red-600 text-sm p-3 rounded-lg flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
                     <AlertTriangle className="h-4 w-4" />
                     {error}
                 </div>
             )}

             <div className="space-y-1">
                 <label className="text-xs font-bold text-gray-500 uppercase ml-1">Identifiant</label>
                 <div className="relative">
                     <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                         <ShieldCheck className="h-5 w-5 text-gray-400" />
                     </div>
                     <input 
                       type="text" 
                       value={username}
                       onChange={(e) => setUsername(e.target.value)}
                       className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all font-medium"
                       placeholder="Nom d'utilisateur"
                       required
                     />
                 </div>
             </div>

             <div className="space-y-1">
                 <label className="text-xs font-bold text-gray-500 uppercase ml-1">Mot de passe</label>
                 <div className="relative">
                     <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                         <KeyRound className="h-5 w-5 text-gray-400" />
                     </div>
                     <input 
                       type="password" 
                       value={password}
                       onChange={(e) => setPassword(e.target.value)}
                       className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all font-medium"
                       placeholder="••••••••"
                       required
                     />
                 </div>
             </div>

             <button 
               type="submit" 
               disabled={isLoading}
               className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 rounded-xl shadow-lg shadow-blue-600/30 transition-all active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
             >
               {isLoading ? (
                   <span className="h-5 w-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
               ) : (
                   <>
                    <LogIn className="h-5 w-5" />
                    Se connecter
                   </>
               )}
             </button>
          </form>

          <div className="mt-6 text-center">
              <button 
                onClick={() => setShowRecovery(true)}
                className="text-xs text-gray-400 hover:text-blue-600 font-medium transition-colors"
              >
                  Mot de passe oublié ?
              </button>
          </div>
        </div>
        
        <div className="bg-gray-50 p-4 text-center border-t border-gray-100">
            <p className="text-xs text-gray-400">© 2025 OptiPick Solutions v1.2</p>
        </div>
      </div>

      {/* RECOVERY MODAL */}
      {showRecovery && (
          <div className="absolute inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-6 animate-in fade-in">
              <div className="bg-white w-full max-w-sm rounded-2xl p-6 shadow-2xl relative">
                  <button onClick={() => setShowRecovery(false)} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600">
                      <X className="h-5 w-5" />
                  </button>
                  
                  <h3 className="text-lg font-bold text-gray-900 mb-2">Récupération d'accès</h3>
                  
                  <div className="bg-blue-50 p-3 rounded-lg mb-4 text-sm text-blue-800 border border-blue-100">
                      <p className="font-bold mb-1">Pour les utilisateurs :</p>
                      <p>Veuillez contacter votre administrateur pour réinitialiser votre mot de passe.</p>
                  </div>

                  <div className="border-t border-gray-100 pt-4">
                      <p className="text-xs font-bold text-gray-500 uppercase mb-2">Administrateur (Urgence)</p>
                      <p className="text-xs text-gray-500 mb-3">
                          Si vous êtes l'admin et avez perdu votre accès, entrez la clé de récupération système.
                      </p>
                      <form onSubmit={handleRecoverySubmit} className="space-y-3">
                          <input 
                            type="text" 
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none"
                            placeholder="Clé de récupération"
                            value={recoveryKey}
                            onChange={(e) => setRecoveryKey(e.target.value)}
                          />
                          <button className="w-full bg-slate-800 text-white py-2 rounded-lg text-sm font-bold hover:bg-slate-900">
                              Réinitialiser Admin
                          </button>
                      </form>
                      {recoveryMessage && (
                          <p className={`text-xs mt-2 font-bold ${recoveryMessage.includes('Succès') ? 'text-green-600' : 'text-red-600'}`}>
                              {recoveryMessage}
                          </p>
                      )}
                  </div>
              </div>
          </div>
      )}

    </div>
  );
};
