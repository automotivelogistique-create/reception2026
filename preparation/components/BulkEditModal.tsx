import React, { useState } from 'react';
import { X, Save, CalendarDays, Users, Zap, Factory, AlertCircle } from 'lucide-react';
import { User, OrderPriority } from '../types';

interface BulkEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (updates: { launchDate?: string; assignedToUserId?: string; priority?: OrderPriority; uap?: string }) => void;
  selectedCount: number;
  users: User[];
  uapList: string[];
  enableLaunchDate: boolean;
  enableUap: boolean;
}

export const BulkEditModal: React.FC<BulkEditModalProps> = ({
  isOpen,
  onClose,
  onSave,
  selectedCount,
  users,
  uapList,
  enableLaunchDate,
  enableUap
}) => {
  const [launchDate, setLaunchDate] = useState('');
  const [assignedToUserId, setAssignedToUserId] = useState('');
  const [priority, setPriority] = useState<string>('');
  const [uap, setUap] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    const updates: any = {};
    if (enableLaunchDate && launchDate) updates.launchDate = launchDate;
    if (assignedToUserId) updates.assignedToUserId = assignedToUserId;
    if (priority) updates.priority = priority as OrderPriority;
    if (enableUap && uap) updates.uap = uap;

    onSave(updates);
    onClose();
    
    setLaunchDate('');
    setAssignedToUserId('');
    setPriority('');
    setUap('');
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4 animate-in fade-in">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm border border-gray-200 overflow-hidden transform animate-in zoom-in-95 flex flex-col">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center relative">
          <div>
            <h3 className="font-bold text-gray-900 text-lg">Édition en lot</h3>
            <p className="text-xs text-blue-600 font-medium mt-0.5">{selectedCount} ordre(s) sélectionné(s)</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1 rounded-full transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Info Banner */}
        <div className="bg-blue-50/50 px-6 py-3 border-b border-blue-100/50 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-blue-500 mt-0.5 flex-shrink-0" />
            <p className="text-[11px] text-blue-800 leading-snug">
                Les champs laissés vides conserveront leurs valeurs actuelles sur les ordres sélectionnés.
            </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
            
            {/* 1. Date de lancement */}
            {enableLaunchDate && (
                <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-400 uppercase flex items-center gap-2 tracking-wider">
                        <CalendarDays className="h-4 w-4 text-slate-400" /> Date de lancement
                    </label>
                    <input 
                        type="date" 
                        value={launchDate}
                        placeholder="jj/mm/aaaa"
                        onChange={(e) => setLaunchDate(e.target.value)}
                        className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none text-gray-700 bg-gray-50/30 transition-all placeholder:text-gray-300"
                    />
                </div>
            )}

            {/* 2. Affectation */}
            <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase flex items-center gap-2 tracking-wider">
                    <Users className="h-4 w-4 text-slate-400" /> Affectation
                </label>
                <select
                    value={assignedToUserId}
                    onChange={(e) => setAssignedToUserId(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white text-gray-700 transition-all appearance-none"
                    style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' fill=\'none\' viewBox=\'0 0 24 24\' stroke=\'%2394a3b8\'%3E%3Cpath stroke-linecap=\'round\' stroke-linejoin=\'round\' stroke-width=\'2\' d=\'M19 9l-7 7-7-7\'%3E%3C/path%3E%3C/svg%3E")', backgroundRepeat: 'no-repeat', backgroundPosition: 'right 0.75rem center', backgroundSize: '1rem' }}
                >
                    <option value="">-- Ne pas modifier --</option>
                    {users.filter(u => u.role === 'warehouse').map(u => (
                        <option key={u.id} value={u.id}>{u.fullName}</option>
                    ))}
                </select>
            </div>

            {/* 3. Priorité */}
            <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase flex items-center gap-2 tracking-wider">
                    <Zap className="h-4 w-4 text-slate-400" /> Priorité
                </label>
                <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white text-gray-700 transition-all appearance-none"
                    style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' fill=\'none\' viewBox=\'0 0 24 24\' stroke=\'%2394a3b8\'%3E%3Cpath stroke-linecap=\'round\' stroke-linejoin=\'round\' stroke-width=\'2\' d=\'M19 9l-7 7-7-7\'%3E%3C/path%3E%3C/svg%3E")', backgroundRepeat: 'no-repeat', backgroundPosition: 'right 0.75rem center', backgroundSize: '1rem' }}
                >
                    <option value="">-- Ne pas modifier --</option>
                    <option value="normal">Normal</option>
                    <option value="urgent">Urgent</option>
                    <option value="very_urgent">Très Urgent</option>
                </select>
            </div>

            {/* 4. UAP */}
            {enableUap && (
                <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-400 uppercase flex items-center gap-2 tracking-wider">
                        <Factory className="h-4 w-4 text-slate-400" /> Unité de Production (UAP)
                    </label>
                    <select
                        value={uap}
                        onChange={(e) => setUap(e.target.value)}
                        className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white text-gray-700 transition-all appearance-none"
                        style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' fill=\'none\' viewBox=\'0 0 24 24\' stroke=\'%2394a3b8\'%3E%3Cpath stroke-linecap=\'round\' stroke-linejoin=\'round\' stroke-width=\'2\' d=\'M19 9l-7 7-7-7\'%3E%3C/path%3E%3C/svg%3E")', backgroundRepeat: 'no-repeat', backgroundPosition: 'right 0.75rem center', backgroundSize: '1rem' }}
                    >
                        <option value="">-- Ne pas modifier --</option>
                        {uapList.map((u, i) => (
                            <option key={i} value={u}>{u}</option>
                        ))}
                    </select>
                </div>
            )}

            <div className="pt-6 flex gap-3 mt-2">
                <button 
                    type="button" 
                    onClick={onClose} 
                    className="flex-1 py-3 bg-white border border-gray-200 text-gray-700 font-bold rounded-xl hover:bg-gray-50 transition-all active:scale-[0.98] shadow-sm"
                >
                    Annuler
                </button>
                <button 
                    type="submit" 
                    className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all active:scale-[0.98] shadow-lg shadow-blue-200 flex items-center justify-center gap-2"
                >
                    <Save className="h-4 w-4" />
                    Valider
                </button>
            </div>
        </form>
      </div>
    </div>
  );
};