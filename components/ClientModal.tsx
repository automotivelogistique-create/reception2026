import React, { useState } from 'react';
import { X, User, Save, MapPin, Phone, Mail } from 'lucide-react';
import { Client } from '../types';

interface Props {
  onSave: (client: Client) => void;
  onClose: () => void;
  existingClient?: Client;
}

export const ClientModal: React.FC<Props> = ({ onSave, onClose, existingClient }) => {
  const [name, setName] = useState(existingClient?.name || '');
  const [address, setAddress] = useState(existingClient?.address || '');
  const [phone, setPhone] = useState(existingClient?.phone || '');
  const [email, setEmail] = useState(existingClient?.email || '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
        id: existingClient?.id || Date.now().toString(),
        name,
        address,
        phone,
        email
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <h3 className="font-bold text-slate-800 text-lg">Fiche Client</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 hover:bg-slate-200 rounded-full">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nom du Client / Raison Sociale</label>
                <div className="relative">
                    <User size={18} className="absolute top-3 left-3 text-slate-400" />
                    <input 
                        type="text" 
                        required
                        value={name}
                        onChange={e => setName(e.target.value)}
                        className="w-full pl-10 pr-3 py-2 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-500"
                        placeholder="Ex: G.D. S.R.L"
                    />
                </div>
            </div>

            <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Adresse Complète</label>
                <div className="relative">
                    <MapPin size={18} className="absolute top-3 left-3 text-slate-400" />
                    <textarea 
                        required
                        rows={3}
                        value={address}
                        onChange={e => setAddress(e.target.value)}
                        className="w-full pl-10 pr-3 py-2 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-500"
                        placeholder="Ex: Area Artiginale D2a, Rio Rotaldo&#10;15035 Frassinello&#10;Italie"
                    />
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Téléphone</label>
                    <div className="relative">
                        <Phone size={18} className="absolute top-3 left-3 text-slate-400" />
                        <input 
                            type="text" 
                            value={phone}
                            onChange={e => setPhone(e.target.value)}
                            className="w-full pl-10 pr-3 py-2 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-500"
                            placeholder="+39 ..."
                        />
                    </div>
                </div>
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Email (Optionnel)</label>
                    <div className="relative">
                        <Mail size={18} className="absolute top-3 left-3 text-slate-400" />
                        <input 
                            type="email" 
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                            className="w-full pl-10 pr-3 py-2 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-sky-500"
                            placeholder="contact@client.com"
                        />
                    </div>
                </div>
            </div>

            <button type="submit" className="w-full py-3 bg-sky-600 hover:bg-sky-700 text-white rounded-xl font-bold shadow-lg shadow-sky-200 mt-4 flex justify-center items-center gap-2">
                <Save size={18} />
                <span>Enregistrer Client</span>
            </button>
        </form>
      </div>
    </div>
  );
};