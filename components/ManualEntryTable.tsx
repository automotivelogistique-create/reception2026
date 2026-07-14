import React, { useState, useRef, useEffect } from 'react';
import { InvoiceItem } from '../types';
import { Plus, Trash2 } from 'lucide-react';

interface Props {
  items: InvoiceItem[];
  onChange: (items: InvoiceItem[]) => void;
}

export const ManualEntryTable: React.FC<Props> = ({ items, onChange }) => {
  const [code, setCode] = useState('');
  const [designation, setDesignation] = useState('');
  const [quantity, setQuantity] = useState<number>(1);
  const codeInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
     codeInputRef.current?.focus();
  }, []);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || quantity <= 0) return;

    const newItem: InvoiceItem = {
      code: code.trim(),
      designation: designation.trim() || 'Article inconnu',
      expectedQuantity: quantity,
      location: 'N/A'
    };

    onChange([...items, newItem]);
    
    // Reset form and focus code
    setCode('');
    setDesignation('');
    setQuantity(1);
    setTimeout(() => {
        codeInputRef.current?.focus();
    }, 0);
  };

  const handleRemove = (index: number) => {
    onChange(items.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleAdd} className="flex items-end gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
         <div className="flex-1">
             <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Code Article *</label>
             <input 
                ref={codeInputRef}
                type="text" 
                value={code} 
                onChange={e => setCode(e.target.value)}
                className="w-full px-2 py-1.5 text-sm border border-slate-200 rounded focus:ring-2 focus:ring-indigo-500 outline-none" 
                placeholder="Ex: 5556-T"
                required
             />
         </div>
         <div className="flex-[1.5]">
             <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Désignation</label>
             <input 
                type="text" 
                value={designation} 
                onChange={e => setDesignation(e.target.value)}
                className="w-full px-2 py-1.5 text-sm border border-slate-200 rounded focus:ring-2 focus:ring-indigo-500 outline-none" 
                placeholder="Optionnel"
             />
         </div>
         <div className="w-20">
             <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Qté *</label>
             <input 
                type="number" 
                min="1"
                value={quantity} 
                onChange={e => setQuantity(parseInt(e.target.value) || 1)}
                className="w-full px-2 py-1.5 text-sm border border-slate-200 rounded focus:ring-2 focus:ring-indigo-500 outline-none text-right" 
                required
             />
         </div>
         <button type="submit" className="bg-indigo-600 text-white p-1.5 rounded hover:bg-indigo-700 transition-colors h-[34px] flex items-center shadow-sm">
            <Plus size={18} />
         </button>
      </form>

      {items.length > 0 && (
          <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                          <th className="px-3 py-2 font-semibold">Code Article</th>
                          <th className="px-3 py-2 font-semibold">Désignation</th>
                          <th className="px-3 py-2 font-semibold text-right">Qté</th>
                          <th className="px-3 py-2 w-10"></th>
                      </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                      {items.map((item, idx) => (
                          <tr key={idx} className="hover:bg-slate-50">
                              <td className="px-3 py-2 font-medium text-slate-800">{item.code}</td>
                              <td className="px-3 py-2 text-slate-500 truncate max-w-[150px]" title={item.designation}>{item.designation}</td>
                              <td className="px-3 py-2 text-right font-medium">{item.expectedQuantity}</td>
                              <td className="px-3 py-2 text-center">
                                  <button onClick={() => handleRemove(idx)} className="text-slate-400 hover:text-rose-500 transition-colors">
                                      <Trash2 size={14} />
                                  </button>
                              </td>
                          </tr>
                      ))}
                  </tbody>
              </table>
          </div>
      )}
    </div>
  );
};
