import React from 'react';
import { Truck, PackageCheck, ArrowRight, ArrowLeftRight, LogOut, Settings, ClipboardList } from 'lucide-react';
import { AppMode } from '../types';
import { useAuth } from '../AuthContext';

interface Props {
  onSelectMode: (mode: AppMode) => void;
  user: string;
  onLogout: () => void;
  onOpenConfiguration: () => void;
}

export const ModeSelectionScreen: React.FC<Props> = ({ onSelectMode, user, onLogout, onOpenConfiguration }) => {
  const { hasRight } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 relative">
      <button 
        onClick={onLogout}
        className="absolute top-8 right-8 flex items-center gap-2 text-slate-500 hover:text-rose-600 px-4 py-2 hover:bg-slate-100 rounded-xl transition-colors font-medium"
      >
        <LogOut size={20} />
        Déconnexion
      </button>

      <div className="text-center mb-12">
        <h1 className="text-3xl font-bold text-slate-900 mb-2">Bonjour, {user}</h1>
        <p className="text-slate-500">Sélectionnez un module pour commencer.</p>
      </div>

      <div className={`grid grid-cols-1 md:grid-cols-2 gap-8 w-full max-w-4xl ${hasRight('access_settings') ? 'lg:grid-cols-3 lg:max-w-6xl' : ''}`}>
        {/* Module Réception */}
        <button 
          onClick={() => onSelectMode('RECEPTION')}
          className="group relative bg-white p-8 rounded-3xl shadow-lg border-2 border-transparent hover:border-indigo-500 transition-all duration-300 flex flex-col items-center text-center hover:shadow-2xl hover:shadow-indigo-100"
        >
          <div className="w-24 h-24 bg-indigo-100 rounded-full flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300 flex-shrink-0">
            <PackageCheck size={48} className="text-indigo-600" />
          </div>
          <h2 className="text-2xl font-bold text-slate-800 mb-2">Réception</h2>
          <p className="text-slate-500 mb-6">Pointage des entrées fournisseurs, contrôle qualité et mise en stock.</p>
          <div className="mt-auto px-6 py-2 bg-indigo-50 text-indigo-700 rounded-full text-sm font-bold flex items-center gap-2 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
            Accéder au module <ArrowRight size={16} />
          </div>
        </button>

        {/* Module Livraison */}
        <button 
          onClick={() => onSelectMode('DELIVERY')}
          className="group relative bg-white p-8 rounded-3xl shadow-lg border-2 border-transparent hover:border-sky-500 transition-all duration-300 flex flex-col items-center text-center hover:shadow-2xl hover:shadow-sky-100"
        >
          <div className="w-24 h-24 bg-sky-100 rounded-full flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300 flex-shrink-0">
            <Truck size={48} className="text-sky-600" />
          </div>
          <h2 className="text-2xl font-bold text-slate-800 mb-2">Livraison</h2>
          <p className="text-slate-500 mb-6">Préparation des commandes clients, scan de sortie et expédition.</p>
          <div className="mt-auto px-6 py-2 bg-sky-50 text-sky-700 rounded-full text-sm font-bold flex items-center gap-2 group-hover:bg-sky-600 group-hover:text-white transition-colors">
            Accéder au module <ArrowRight size={16} />
          </div>
        </button>

        {/* Module Préparation */}
        <button 
          onClick={() => onSelectMode('PREPARATION')}
          className={`group relative bg-white p-8 rounded-3xl shadow-lg border-2 border-transparent hover:border-violet-500 transition-all duration-300 flex flex-col items-center text-center hover:shadow-2xl hover:shadow-violet-100 ${hasRight('access_settings') ? '' : 'md:col-span-2'}`}
        >
          <div className="w-24 h-24 bg-violet-100 rounded-full flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300 flex-shrink-0">
            <ClipboardList size={48} className="text-violet-600" />
          </div>
          <h2 className="text-2xl font-bold text-slate-800 mb-2">Préparation</h2>
          <p className="text-slate-500 mb-6">Picking des ordres de fabrication, suivi des manquants et pointage haute précision.</p>
          <div className="mt-auto px-6 py-2 bg-violet-50 text-violet-700 rounded-full text-sm font-bold flex items-center gap-2 group-hover:bg-violet-600 group-hover:text-white transition-colors">
            Accéder au module <ArrowRight size={16} />
          </div>
        </button>

        {/* Module Configuration (Admin Only) */}
        {hasRight('access_settings') && (
          <button 
            onClick={onOpenConfiguration}
            className="group relative bg-white p-8 rounded-3xl shadow-lg border-2 border-transparent hover:border-slate-500 transition-all duration-300 flex flex-col items-center text-center hover:shadow-2xl hover:shadow-slate-100"
          >
            <div className="w-24 h-24 bg-slate-100 rounded-full flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300 flex-shrink-0">
              <Settings size={48} className="text-slate-600" />
            </div>
            <h2 className="text-2xl font-bold text-slate-800 mb-2">Configuration</h2>
            <p className="text-slate-500 mb-6">Gestion des accès, des utilisateurs et paramétrage du système.</p>
            <div className="mt-auto px-6 py-2 bg-slate-50 text-slate-700 rounded-full text-sm font-bold flex items-center gap-2 group-hover:bg-slate-600 group-hover:text-white transition-colors">
              Accéder au module <ArrowRight size={16} />
            </div>
          </button>
        )}
      </div>

      <div className="mt-12 flex items-center gap-2 text-slate-400 text-sm">
        <ArrowLeftRight size={16} />
        <span>Logistique V2.0</span>
      </div>
    </div>
  );
};

export default ModeSelectionScreen;