import React, { useState, lazy, Suspense } from 'react';
import { ArrowLeftRight, ShieldAlert } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { useMutationQueue } from '../hooks/useMutationQueue';
import { useQualitySSE } from '../hooks/useQualitySSE';

const QualityAdminPanel = lazy(() => import('./QualityAdminPanel'));

export default function QualityModule() {
  const { user, token, logout } = useAuth();
  const { clearQueue } = useMutationQueue();

  // SSE pour recharger QualityAdminPanel lors de changements de droits (il ne refresh pas tout seul)
  const [reloadKey, setReloadKey] = useState(0);
  useQualitySSE({
    onRightsChanged: () => setReloadKey(k => k + 1),
  }, token);

  const handleLogout = () => { clearQueue(); logout(); };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 shadow-sm z-20 relative">
        <div className="flex items-center gap-2">
          <div className="bg-rose-600 p-1.5 rounded-lg">
            <ShieldAlert size={20} className="text-white" />
          </div>
          <span className="font-bold text-lg text-slate-800">Gestion Liste Rouge Qualité</span>
        </div>
        <button onClick={handleLogout}
          className="flex items-center gap-2 text-slate-500 hover:text-rose-600 px-3 py-1.5 rounded-lg hover:bg-rose-50 transition-colors text-sm font-medium">
          <ArrowLeftRight size={18} />
          <span className="hidden md:inline">Déconnexion</span>
        </button>
      </header>
      <div className="flex-1 p-8 max-w-6xl mx-auto w-full">
        <Suspense fallback={<div className="p-8 text-center text-slate-500">Chargement panel qualité…</div>}>
          {/* QualityAdminPanel n'a aucun prop — il fait son propre fetch */}
          <QualityAdminPanel key={reloadKey} />
        </Suspense>
      </div>
    </div>
  );
}
