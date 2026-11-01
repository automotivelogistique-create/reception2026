
import React, { useState } from 'react';
import { X, User, Save, MapPin, Phone, Mail, Truck } from 'lucide-react';
import { Client, Supplier } from '../types';

interface Props {
  type: 'CLIENT' | 'SUPPLIER';
  onSave: (data: Client | Supplier) => void;
  onClose: () => void;
  existingData?: Client | Supplier;
}

export const ThirdPartyModal: React.FC<Props> = ({ type, onSave, onClose, existingData }) => {
  const [name, setName] = useState(existingData?.name || '');
  const [address, setAddress] = useState(existingData?.address || '');
  const [phone, setPhone] = useState(existingData?.phone || '');
  const [email, setEmail] = useState(existingData?.email || '');

  const isClient = type === 'CLIENT';
  const label = isClient ? 'Client' : 'Fournisseur';
  const color = isClient ? 'text-sky-600' : 'text-indigo-600';
  const btnColor = isClient ? 'bg-sky-600 hover:bg-sky-700 shadow-sky-200' : 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-200';
  const ringColor = isClient ? 'focus:ring-sky-500' : 'focus:ring-indigo-500';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
        id: existingData?.id || Date.now().toString(),
        name,
        address,
        phone,
        email
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <div className="flex items-center gap-2">
             {isClient ? <User className={color} size={20} /> : <Truck className={color} size={20} />}
             <h3 className="font-bold text-slate-800 text-lg">Nouveau {label}</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 hover:bg-slate-200 rounded-full">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
            
            <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nom / Raison Sociale</label>
                <div className="relative">
                    <User size={18} className="absolute top-3 left-3 text-slate-400" />
                    <input 
                        type="text" 
                        required
                        value={name}
                        onChange={e => setName(e.target.value)}
                        className={`w-full pl-10 pr-3 py-2 bg-white border border-slate-200 rounded-lg focus:ring-2 ${ringColor}`}
                        placeholder={`Ex: ${isClient ? 'G.D. S.R.L' : 'Fournisseur SA'}`}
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
                        className={`w-full pl-10 pr-3 py-2 bg-white border border-slate-200 rounded-lg focus:ring-2 ${ringColor}`}
                        placeholder="Adresse postale complète..."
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
                            className={`w-full pl-10 pr-3 py-2 bg-white border border-slate-200 rounded-lg focus:ring-2 ${ringColor}`}
                            placeholder="+33 ..."
                        />
                    </div>
                </div>
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Email</label>
                    <div className="relative">
                        <Mail size={18} className="absolute top-3 left-3 text-slate-400" />
                        <input 
                            type="email" 
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                            className={`w-full pl-10 pr-3 py-2 bg-white border border-slate-200 rounded-lg focus:ring-2 ${ringColor}`}
                            placeholder="contact@email.com"
                        />
                    </div>
                </div>
            </div>

            <button type="submit" className={`w-full py-3 text-white rounded-xl font-bold shadow-lg mt-4 flex justify-center items-center gap-2 ${btnColor}`}>
                <Save size={18} />
                <span>Enregistrer {label}</span>
            </button>
        </form>
      </div>
    </div>
  );
};

export default ThirdPartyModal;
