import React, { useMemo } from 'react';
import { Package, FileUp, ClipboardList, AlertTriangle, LayoutDashboard, Settings as SettingsIcon, Shield, LogOut, User as UserIcon, Plus, FilePlus, BarChart3, MessageSquare, Ban, Menu, X, Wifi, Activity } from 'lucide-react';
import { ManufacturingOrder, Message, User } from '../types';

interface RealtimeBadgeProps {
  isRealtimeSynced: boolean;
  lastEventTs: number;
}

const RealtimeBadge: React.FC<RealtimeBadgeProps> = ({ isRealtimeSynced, lastEventTs }) => {
  const online = isRealtimeSynced;
  // vert = données reçues dans les < 15s ; ambre = connecté mais inactif ; rouge = déconnecté
  const dataFresh = Date.now() - lastEventTs < 15000;
  const state: 'live' | 'idle' | 'offline' = !online ? 'offline' : (dataFresh ? 'live' : 'idle');
  const cfg = state === 'live' ? { bg: 'bg-emerald-500/15', ring: 'ring-emerald-400/30', txt: 'text-emerald-600', dot: 'bg-emerald-400 animate-pulse', label: 'En direct' }
    : state === 'idle' ? { bg: 'bg-amber-400/10', ring: 'ring-amber-400/40', txt: 'text-amber-600', dot: 'bg-amber-400', label: 'Connecté…' }
    : { bg: 'bg-rose-500/10', ring: 'ring-rose-400/40', txt: 'text-rose-600', dot: 'bg-rose-400', label: 'Hors ligne' };
  return (
    <span className={`inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-0.5 rounded-full transition-all ring-1 ${cfg.bg} ${cfg.ring} ${cfg.txt}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`}></span>
      {cfg.label}
    </span>
  );
};

interface HeaderProps {
  onOpenImport: () => void;
  onOpenCreate: () => void;
  currentView: 'picking' | 'shortages' | 'dashboard' | 'settings' | 'messaging' | 'exclusions';
  onViewChange: (view: 'picking' | 'shortages' | 'dashboard' | 'settings' | 'messaging' | 'exclusions') => void;
  orders: ManufacturingOrder[];
  messages: Message[];
  currentUser: User;
  onLogout: () => void;
  canAccessSettings: boolean;
  canImport: boolean;
  onlyMobileNav?: boolean;
  isRealtimeSynced?: boolean;
  lastEventTs?: number;
}

export const Header: React.FC<HeaderProps> = ({ 
  onOpenImport,
  onOpenCreate,
  currentView, 
  onViewChange, 
  orders, 
  messages,
  currentUser,
  onLogout,
  canAccessSettings,
  canImport,
  onlyMobileNav = false,
  isRealtimeSynced = false,
  lastEventTs = 0
}) => {
  const totalShortages = orders.reduce((acc, order) => {
    if (order.status === 'cancelled') return acc;
    const isPrepCycleFinished = ['finished', 'delivered'].includes(order.status) || (order.timer && order.timer.status === 'finished');
    if (!isPrepCycleFinished) return acc;
    const missingLines = order.materials.filter(m => m.pickedQuantity < m.quantity - 0.0001 && !m.isShortageResolved).length;
    return acc + missingLines;
  }, 0);

  const unreadMessagesCount = messages.filter(m => m.receiverId === currentUser.id && !m.isRead).length;

  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  // Barre de navigation mobile (bas de l'écran)
  const mobileBottomNav = (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 z-[110] shadow-[0_-2px_10px_rgba(0,0,0,0.1)]">
      <div className="flex justify-around items-center h-16">
        {currentUser.role !== 'warehouse' && (
          <button onClick={() => onViewChange('dashboard')} className={`flex flex-col items-center justify-center w-full h-full space-y-1 ${currentView === 'dashboard' ? 'text-blue-600' : 'text-gray-400'}`}>
            <BarChart3 className="h-5 w-5" /><span className="text-[10px] font-black uppercase">Stats</span>
          </button>
        )}
        <button onClick={() => onViewChange('picking')} className={`flex flex-col items-center justify-center w-full h-full space-y-1 ${currentView === 'picking' ? 'text-blue-600' : 'text-gray-400'}`}>
          <ClipboardList className="h-5 w-5" /><span className="text-[10px] font-black uppercase">Prépa.</span>
        </button>
        <button onClick={() => onViewChange('messaging')} className={`flex flex-col items-center justify-center w-full h-full space-y-1 relative ${currentView === 'messaging' ? 'text-blue-600' : 'text-gray-400'}`}>
          <div className="relative">
            <MessageSquare className="h-5 w-5" />
            {unreadMessagesCount > 0 && <span className="absolute -top-1.5 -right-1.5 bg-red-600 text-white text-[9px] font-bold px-1 rounded-full border border-white">{unreadMessagesCount}</span>}
          </div>
          <span className="text-[10px] font-black uppercase">Chat</span>
        </button>
        <button onClick={() => onViewChange('exclusions')} className={`flex flex-col items-center justify-center w-full h-full space-y-1 ${currentView === 'exclusions' ? 'text-red-600' : 'text-gray-400'}`}>
          <Ban className="h-5 w-5" />
          <span className="text-[10px] font-black uppercase">Exclu.</span>
        </button>
        <button onClick={() => onViewChange('shortages')} className={`flex flex-col items-center justify-center w-full h-full space-y-1 relative ${currentView === 'shortages' ? 'text-blue-600' : 'text-gray-400'}`}>
          <div className="relative">
            <AlertTriangle className="h-5 w-5" />
            {totalShortages > 0 && <span className="absolute -top-1.5 -right-1.5 bg-red-600 text-white text-[9px] font-bold px-1 rounded-full border border-white">{totalShortages}</span>}
          </div>
          <span className="text-[10px] font-black uppercase">Manquants</span>
        </button>
      </div>
    </nav>
  );

  // Petit header mobile en haut
  const mobileTopBar = (
    <header className="md:hidden bg-slate-950 text-white sticky top-0 z-[100]">
      <div className="flex items-center justify-between px-3 h-14">
        <div className="flex items-center gap-2">
          <div className="bg-blue-600 p-1.5 rounded-lg shadow-lg shadow-blue-600/20">
            <Package className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-black tracking-tight leading-none uppercase">OptiPick</h1>
            <p className="text-[8px] text-slate-500 font-bold uppercase mt-0.5 tracking-widest">{currentUser.username}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {canImport && (
            <>
              <button onClick={onOpenCreate} className="p-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-all active:scale-95" title="Nouveau OF">
                <Plus className="h-4 w-4 stroke-[3px]" />
              </button>
              <button onClick={onOpenImport} className="p-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-all active:scale-95" title="Importer Excel">
                <FilePlus className="h-4 w-4" />
              </button>
            </>
          )}
          {canAccessSettings && (
            <button onClick={() => onViewChange('settings')} className={`p-2 rounded-lg border transition-all ${currentView === 'settings' ? 'bg-slate-700 border-slate-600 text-white' : 'bg-slate-900 border-slate-800 text-slate-400'}`}>
              <SettingsIcon className="h-4 w-4" />
            </button>
          )}
          <button onClick={onLogout} className="p-2 rounded-lg border bg-slate-900 border-slate-800 text-red-400">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );

  // Header principal Desktop (haut de l'écran)
  const desktopHeader = (
    <header className="hidden md:block bg-slate-950 text-white shadow-xl sticky top-0 z-[100]">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
        
        {/* LOGO & TITRE */}
        <div className="flex items-center gap-3 flex-shrink-0">
          <div className="bg-blue-600 p-2 rounded-xl shadow-lg shadow-blue-600/20">
            <Package className="h-6 w-6 text-white" />
          </div>
          <div className="hidden lg:block">
            <h1 className="text-lg font-black tracking-tight leading-none uppercase">OptiPick</h1>
            <p className="text-[9px] text-slate-500 font-bold uppercase mt-1 tracking-widest">{currentUser.username}</p>
          </div>
          <div className="flex items-center gap-2">
          <RealtimeBadge isRealtimeSynced={isRealtimeSynced} lastEventTs={lastEventTs} />
        </div>
        </div>

        {/* NAVIGATION DESKTOP/TABLETTE (CENTRE) */}
        <nav className="flex items-center bg-slate-900/50 rounded-2xl p-1 border border-slate-800">
          {currentUser.role !== 'warehouse' && (
            <button 
              onClick={() => onViewChange('dashboard')} 
              className={`flex flex-col items-center justify-center px-4 py-1 rounded-xl transition-all ${currentView === 'dashboard' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}
            >
              <BarChart3 className="h-4 w-4 mb-0.5" />
              <span className="text-[9px] font-black uppercase tracking-wider">Stats</span>
            </button>
          )}
          <button 
            onClick={() => onViewChange('picking')} 
            className={`flex flex-col items-center justify-center px-4 py-1 rounded-xl transition-all ${currentView === 'picking' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}
          >
            <ClipboardList className="h-4 w-4 mb-0.5" />
            <span className="text-[9px] font-black uppercase tracking-wider">Prépa.</span>
          </button>
          <button 
            onClick={() => onViewChange('messaging')} 
            className={`flex flex-col items-center justify-center px-4 py-1 rounded-xl transition-all relative ${currentView === 'messaging' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}
          >
            <div className="relative">
              <MessageSquare className="h-4 w-4 mb-0.5" />
              {unreadMessagesCount > 0 && <span className="absolute -top-1.5 -right-2.5 bg-red-600 text-white text-[8px] font-black px-1 rounded-full border border-slate-950">{unreadMessagesCount}</span>}
            </div>
            <span className="text-[9px] font-black uppercase tracking-wider">Messagerie</span>
          </button>
          <button 
            onClick={() => onViewChange('exclusions')} 
            className={`flex flex-col items-center justify-center px-4 py-1 rounded-xl transition-all ${currentView === 'exclusions' ? 'bg-red-600 text-white shadow-lg' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}
          >
            <Ban className="h-4 w-4 mb-0.5" />
            <span className="text-[9px] font-black uppercase tracking-wider">Exclusions</span>
          </button>
          <button 
            onClick={() => onViewChange('shortages')} 
            className={`flex flex-col items-center justify-center px-4 py-1 rounded-xl transition-all relative ${currentView === 'shortages' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}
          >
            <div className="relative">
              <AlertTriangle className="h-4 w-4 mb-0.5" />
              {totalShortages > 0 && <span className="absolute -top-1.5 -right-2.5 bg-red-600 text-white text-[8px] font-black px-1 rounded-full border border-slate-950">{totalShortages}</span>}
            </div>
            <span className="text-[9px] font-black uppercase tracking-wider">Manquants</span>
          </button>
        </nav>

        {/* ACTIONS & OUTILS (DROITE) */}
        <div className="flex items-center gap-1.5">
          {canImport && (
            <div className="flex items-center gap-1.5 mr-2">
              <button onClick={onOpenCreate} className="p-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-all shadow-lg active:scale-95" title="Nouveau OF">
                <Plus className="h-5 w-5 stroke-[3px]" />
              </button>
              <button onClick={onOpenImport} className="p-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl transition-all shadow-lg active:scale-95" title="Importer Excel">
                <FilePlus className="h-5 w-5" />
              </button>
            </div>
          )}
          <div className="h-8 w-px bg-slate-800 mx-1 hidden sm:block"></div>
          <div className="flex items-center gap-1.5">
            {canAccessSettings && (
              <button onClick={() => onViewChange('settings')} className={`p-2.5 rounded-xl border transition-all ${currentView === 'settings' ? 'bg-slate-700 border-slate-600 text-white' : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'}`}>
                <SettingsIcon className="h-5 w-5" />
              </button>
            )}
            <button onClick={onLogout} className="p-2.5 rounded-xl border bg-slate-900 border-slate-800 text-red-400 hover:bg-red-600 hover:text-white hover:border-red-500 transition-all">
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );

  if (onlyMobileNav) {
    // Mode 100% mobile : top bar + bottom nav
    return (
      <>
        {mobileTopBar}
        {mobileBottomNav}
      </>
    );
  }

  // Mode desktop classique
  return (
    <>
      {desktopHeader}
      {mobileBottomNav}
    </>
  );
};
