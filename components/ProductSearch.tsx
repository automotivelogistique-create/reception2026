import React, { useState, useEffect } from 'react';
import { InvoiceItem } from '../types';
import { Search, MapPin, Box, Check } from 'lucide-react';

interface ProductSearchProps {
  items: InvoiceItem[];
  searchQuery: string;
  onSelect: (item: InvoiceItem, qty: number, loc: string) => void;
  onClear: () => void;
}

export const ProductSearch: React.FC<ProductSearchProps> = ({ items, searchQuery, onSelect, onClear }) => {
  const [filtered, setFiltered] = useState<InvoiceItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<InvoiceItem | null>(null);
  
  // Form states
  const [qtyInput, setQtyInput] = useState<number>(1);
  const [locInput, setLocInput] = useState<string>('');

  useEffect(() => {
    if (!searchQuery) {
      setFiltered([]);
      return;
    }
    const lower = searchQuery.toLowerCase();
    const results = items.filter(i => 
      i.code.toLowerCase().includes(lower) || 
      i.designation.toLowerCase().includes(lower)
    );
    setFiltered(results);
  }, [searchQuery, items]);

  const handleSelect = (item: InvoiceItem) => {
    setSelectedItem(item);
    setQtyInput(1); // Default to 1 or maybe remaining qty?
    setLocInput(item.location || '');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedItem) {
      onSelect(selectedItem, qtyInput, locInput);
      setSelectedItem(null);
      setQtyInput(1);
      setLocInput('');
      onClear();
    }
  };

  const handleManualCreate = () => {
      // Create a dummy item for surplus
      const dummy: InvoiceItem = {
          code: searchQuery.toUpperCase(),
          designation: 'Article Non Facturé (Surplus)',
          expectedQuantity: 0,
          colis: 'Hors Liste',
          location: ''
      };
      setSelectedItem(dummy);
      setLocInput('');
  };

  if (!searchQuery && !selectedItem) return null;

  return (
    <div className="bg-white rounded-xl shadow-lg border border-indigo-100 overflow-hidden mb-6 animate-in fade-in slide-in-from-top-4">
      
      {/* Selection Mode */}
      {!selectedItem && (
          <div className="p-2">
            <div className="text-xs font-semibold text-slate-400 uppercase px-3 py-2">Résultats de recherche</div>
            {filtered.length === 0 ? (
                <div className="p-4 text-center">
                    <p className="text-slate-500 mb-2">Aucun article trouvé pour "{searchQuery}"</p>
                    <button 
                        onClick={handleManualCreate}
                        className="text-indigo-600 font-semibold text-sm hover:underline"
                    >
                        + Créer comme Surplus Non Facturé
                    </button>
                </div>
            ) : (
                <ul className="max-h-60 overflow-auto divide-y divide-slate-50">
                    {filtered.map(item => (
                        <li key={item.code}>
                            <button 
                                onClick={() => handleSelect(item)}
                                className="w-full text-left px-4 py-3 hover:bg-indigo-50 transition-colors flex justify-between items-center group"
                            >
                                <div>
                                    <div className="font-bold text-slate-800 group-hover:text-indigo-700">{item.code}</div>
                                    <div className="text-sm text-slate-500">{item.designation}</div>
                                </div>
                                <div className="text-right">
                                    <div className="text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded">Stock: {item.expectedQuantity}</div>
                                </div>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
          </div>
      )}

      {/* Entry Mode */}
      {selectedItem && (
          <form onSubmit={handleSubmit} className="p-4 bg-indigo-50/50">
              <div className="flex justify-between items-start mb-4">
                  <div>
                      <h4 className="font-bold text-slate-800">{selectedItem.code}</h4>
                      <p className="text-sm text-slate-600">{selectedItem.designation}</p>
                  </div>
                  <button type="button" onClick={() => setSelectedItem(null)} className="text-xs text-slate-400 hover:text-slate-600">Annuler</button>
              </div>
              
              <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">Qté Reçue</label>
                      <div className="relative">
                          <Box size={16} className="absolute top-3 left-3 text-slate-400" />
                          <input 
                            type="number" 
                            min="1"
                            value={qtyInput}
                            onChange={e => setQtyInput(parseInt(e.target.value))}
                            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                            autoFocus
                          />
                      </div>
                  </div>
                  <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">Emplacement Réel</label>
                      <div className="relative">
                          <MapPin size={16} className="absolute top-3 left-3 text-slate-400" />
                          <input 
                            type="text" 
                            value={locInput}
                            onChange={e => setLocInput(e.target.value)}
                            placeholder={selectedItem.location || 'Ex: A-01-02'}
                            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                          />
                      </div>
                  </div>
              </div>

              <button 
                type="submit"
                className="w-full py-2 bg-indigo-600 text-white rounded-lg font-bold hover:bg-indigo-700 transition-colors flex justify-center items-center gap-2"
              >
                  <Check size={18} />
                  Confirmer Pointage
              </button>
          </form>
      )}
    </div>
  );
};
