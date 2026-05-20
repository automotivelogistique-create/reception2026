import React, { useState, useRef, useEffect } from 'react';
import { Scan, Plus, Search, ChevronDown, Check, X, Box } from 'lucide-react';
import { InvoiceItem } from '../types';

interface BarcodeScannerProps {
  items?: InvoiceItem[];
  onScan: (code: string, qty?: number, orderNum?: string) => void;
  onSearch: (query: string) => void;
  disabled?: boolean;
}

export const BarcodeScanner: React.FC<BarcodeScannerProps> = ({ items = [], onScan, onSearch, disabled }) => {
  const [inputVal, setInputVal] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  
  // Selection Mode State
  const [selectedItem, setSelectedItem] = useState<InvoiceItem | null>(null);
  const [qtyInput, setQtyInput] = useState<number>(1);
  
  const inputRef = useRef<HTMLInputElement>(null);
  const qtyInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Filter items based on input
  const filteredItems = items.filter(item => 
    item.code.toLowerCase().includes(inputVal.toLowerCase()) || 
    item.designation.toLowerCase().includes(inputVal.toLowerCase())
  ).slice(0, 50); // Limit to 50 results for performance

  // Handle standard submit (Text Input Mode)
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputVal.trim()) return;

    const rawInput = inputVal.trim();
    
    // --- PARSING LOGIC FOR BARCODE ---
    // Format 1: Code;Order;Qty (e.g., CABLE-XYZ;ORD-123;50)
    // Format 2: Code;Qty (e.g., CABLE-XYZ;50)
    
    const parts = rawInput.split(';');

    if (parts.length === 3) {
        // Full format: Code;Order;Qty
        const code = parts[0].trim();
        const orderNum = parts[1].trim();
        const qty = parseInt(parts[2].trim()) || 1;
        onScan(code, qty, orderNum);
        resetInput();
        return;
    } else if (parts.length === 2) {
        // Simple format: Code;Qty
        const code = parts[0].trim();
        const qty = parseInt(parts[1].trim()) || 1;
        onScan(code, qty, undefined);
        resetInput();
        return;
    }

    // --- STANDARD SEARCH / MATCH LOGIC ---
    // Check if input exactly matches a code in the list
    const exactMatch = items.find(i => i.code.toLowerCase() === rawInput.toLowerCase());

    if (exactMatch) {
       // Exact match found -> Switch to Quantity Confirmation Mode
       selectItem(exactMatch);
    } else {
       // Just text -> Perform Search or treat as single scan of a code
       // If it doesn't match a known format, we treat it as a code scan with Qty 1
       onScan(rawInput, 1, undefined);
       resetInput();
    }
  };

  const resetInput = () => {
      setInputVal('');
      setShowDropdown(false);
      // Keep focus
      inputRef.current?.focus();
  };

  const selectItem = (item: InvoiceItem) => {
    setSelectedItem(item);
    setQtyInput(1); // Default quantity
    setInputVal('');
    setShowDropdown(false);
    // Focus qty input on next tick
    setTimeout(() => {
        qtyInputRef.current?.focus();
        qtyInputRef.current?.select();
    }, 50);
  };

  const handleQtyConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedItem && qtyInput > 0) {
        onScan(selectedItem.code, qtyInput, undefined);
        cancelSelection(); // Reset back to search mode
    }
  };

  const cancelSelection = () => {
      setSelectedItem(null);
      setQtyInput(1);
      setTimeout(() => inputRef.current?.focus(), 50);
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node) && !inputRef.current?.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // --- RENDER: QUANTITY CONFIRMATION MODE ---
  if (selectedItem) {
      return (
        <div className="bg-white p-4 rounded-2xl shadow-md border-2 border-indigo-100 mb-6 animate-in fade-in zoom-in-95 duration-200">
             <form onSubmit={handleQtyConfirm} className="flex flex-col gap-3">
                <div className="flex justify-between items-start">
                    <div>
                        <div className="text-xs text-indigo-500 font-bold uppercase mb-1">Article Sélectionné</div>
                        <h3 className="font-bold text-slate-800 text-lg">{selectedItem.code}</h3>
                        <p className="text-sm text-slate-500 line-clamp-1">{selectedItem.designation}</p>
                    </div>
                    <button 
                        type="button" 
                        onClick={cancelSelection}
                        className="p-1 hover:bg-slate-100 rounded-full text-slate-400"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="flex gap-3 items-end">
                    <div className="flex-1">
                        <label className="block text-xs font-bold text-slate-500 mb-1">Quantité Reçue</label>
                        <div className="relative">
                            <Box size={20} className="absolute top-3 left-3 text-slate-400" />
                            <input 
                                ref={qtyInputRef}
                                type="number" 
                                min="1"
                                value={qtyInput}
                                onChange={(e) => setQtyInput(parseInt(e.target.value) || 0)}
                                className="block w-full pl-10 pr-4 py-3 bg-white border-2 border-indigo-500 rounded-xl text-lg font-bold text-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-100"
                            />
                        </div>
                    </div>
                    <button
                        type="submit"
                        className="flex-shrink-0 px-6 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 shadow-lg shadow-indigo-200 transition-all flex items-center gap-2"
                    >
                        <Check size={20} />
                        <span>Confirmer</span>
                    </button>
                </div>
             </form>
        </div>
      );
  }

  // --- RENDER: SEARCH / SCAN MODE ---
  return (
    <div className="bg-white p-4 rounded-2xl shadow-md border border-slate-200 mb-6 relative z-20">
      <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 relative">
        <label className="text-sm font-semibold text-slate-700">Scan & Pointage</label>
        <div className="relative w-full">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            {inputVal ? <Search size={20} /> : <Scan size={20} />}
          </div>
          <input
            ref={inputRef}
            type="text"
            value={inputVal}
            onChange={(e) => {
                setInputVal(e.target.value);
                setShowDropdown(true);
            }}
            onFocus={() => setShowDropdown(true)}
            disabled={disabled}
            autoComplete="off"
            className="block w-full pl-10 pr-10 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl text-lg focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500 transition-colors disabled:opacity-50"
            placeholder="Code;Ordre;Qté ou Recherche..."
            autoFocus
          />
          {/* Dropdown Indicator */}
          <div 
            className="absolute inset-y-0 right-0 pr-3 flex items-center cursor-pointer text-slate-400 hover:text-slate-600"
            onClick={() => {
                if(showDropdown) setShowDropdown(false);
                else {
                    inputRef.current?.focus();
                    setShowDropdown(true);
                }
            }}
          >
             <ChevronDown size={20} />
          </div>

          {/* Autocomplete Dropdown */}
          {showDropdown && !disabled && (
              <div 
                ref={dropdownRef}
                className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-xl border border-slate-100 max-h-60 overflow-y-auto custom-scrollbar z-50 animate-in fade-in zoom-in-95 duration-100"
              >
                  {filteredItems.length === 0 ? (
                      <div className="p-4 text-center text-slate-400 text-sm">
                          {inputVal ? 'Aucun article trouvé' : 'Scannez un code ou tapez pour rechercher...'}
                      </div>
                  ) : (
                      <ul className="py-2">
                          {filteredItems.map(item => (
                              <li key={item.code}>
                                  <button
                                    type="button"
                                    onClick={() => selectItem(item)}
                                    className="w-full text-left px-4 py-3 hover:bg-indigo-50 transition-colors flex justify-between items-center group border-b border-slate-50 last:border-0"
                                  >
                                      <div>
                                          <div className="font-bold text-slate-800 group-hover:text-indigo-700 text-sm">{item.code}</div>
                                          <div className="text-xs text-slate-500 truncate max-w-[200px]">{item.designation}</div>
                                      </div>
                                      <div className="text-right">
                                         <span className="text-[10px] font-bold px-2 py-1 bg-slate-100 rounded text-slate-600">Stock: {item.expectedQuantity}</span>
                                      </div>
                                  </button>
                              </li>
                          ))}
                      </ul>
                  )}
              </div>
          )}
        </div>

        <div className="flex gap-2">
            <button
            type="submit"
            disabled={disabled || !inputVal}
            className="flex-1 py-3 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 disabled:opacity-50 transition-all shadow-sm"
            >
            <div className="flex items-center justify-center gap-2">
                <Plus size={18} />
                <span>Valider</span>
            </div>
            </button>
        </div>
      </form>
    </div>
  );
};