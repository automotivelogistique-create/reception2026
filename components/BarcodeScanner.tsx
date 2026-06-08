import React, { useState, useRef, useEffect } from 'react';
import { Scan, Plus, ChevronDown, Check, X, Box } from 'lucide-react';
import { InvoiceItem } from '../types';

interface BarcodeScannerProps {
  items?: InvoiceItem[];
  onScan: (code: string, qty?: number, orderNum?: string) => void;
  onSearch: (query: string) => void;
  disabled?: boolean;
  variant?: 'desktop' | 'mobile';
}

export const BarcodeScanner: React.FC<BarcodeScannerProps> = ({ items = [], onScan, onSearch, disabled, variant = 'desktop' }) => {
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

  // --- RENDER: MOBILE VARIANT ---
  if (variant === 'mobile') {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
        {/* Barcode illustration */}
        <div className="flex justify-center mb-3">
          <svg width="180" height="40" viewBox="0 0 180 40" className="opacity-60">
            <rect x="0" y="0" width="4" height="36" fill="#374756" />
            <rect x="6" y="4" width="2" height="32" fill="#374756" />
            <rect x="10" y="0" width="6" height="36" fill="#374756" />
            <rect x="18" y="6" width="2" height="28" fill="#374756" />
            <rect x="22" y="0" width="3" height="36" fill="#374756" />
            <rect x="27" y="2" width="5" height="34" fill="#374756" />
            <rect x="34" y="8" width="2" height="24" fill="#374756" />
            <rect x="38" y="0" width="4" height="36" fill="#374756" />
            <rect x="44" y="4" width="2" height="30" fill="#374756" />
            <rect x="48" y="0" width="7" height="36" fill="#374756" />
            <rect x="57" y="6" width="2" height="28" fill="#374756" />
            <rect x="61" y="0" width="3" height="36" fill="#374756" />
            <rect x="66" y="2" width="5" height="34" fill="#374756" />
            <rect x="73" y="0" width="2" height="36" fill="#374756" />
            <rect x="77" y="8" width="4" height="24" fill="#374756" />
            <rect x="83" y="0" width="3" height="36" fill="#374756" />
            <rect x="88" y="4" width="6" height="30" fill="#374756" />
            <rect x="96" y="0" width="2" height="36" fill="#374756" />
            <rect x="100" y="6" width="4" height="28" fill="#374756" />
            <rect x="106" y="0" width="3" height="36" fill="#374756" />
            <rect x="111" y="2" width="5" height="34" fill="#374756" />
            <rect x="118" y="0" width="2" height="36" fill="#374756" />
            <rect x="122" y="8" width="7" height="24" fill="#374756" />
            <rect x="131" y="0" width="3" height="36" fill="#374756" />
            <rect x="136" y="4" width="2" height="30" fill="#374756" />
            <rect x="140" y="0" width="5" height="36" fill="#374756" />
            <rect x="147" y="6" width="2" height="28" fill="#374756" />
            <rect x="151" y="0" width="4" height="36" fill="#374756" />
            <rect x="157" y="2" width="3" height="34" fill="#374756" />
            <rect x="162" y="0" width="6" height="36" fill="#374756" />
            <rect x="170" y="4" width="2" height="30" fill="#374756" />
            <rect x="174" y="0" width="4" height="36" fill="#374756" />
          </svg>
        </div>
        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Scan size={18} className="absolute top-2.5 left-3 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              disabled={disabled}
              autoComplete="off"
              className="block w-full pl-9 pr-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none disabled:opacity-50"
              placeholder="Code-barres..."
              autoFocus
            />
          </div>
          <button
            type="submit"
            disabled={disabled || !inputVal}
            className="px-4 py-2 bg-indigo-600 text-white rounded-lg font-bold text-sm hover:bg-indigo-700 disabled:opacity-50 transition-colors flex items-center gap-1.5 flex-shrink-0"
          >
            <Plus size={16} />
            Ajouter
          </button>
        </form>
      </div>
    );
  }

  // --- RENDER: DESKTOP SEARCH / SCAN MODE ---
  return (
    <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 relative">
      <div className="relative w-full">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
          <Scan size={20} />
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
          readOnly={disabled}
          autoComplete="off"
          className="block w-full pl-10 pr-10 py-3 bg-slate-100 border border-slate-200 rounded-xl text-base focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          placeholder="Code;Ordre;Qté ou Recherche..."
          autoFocus
        />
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

        {showDropdown && !disabled && (
            <div 
              ref={dropdownRef}
              className="absolute top-full left-0 right-0 mt-2 bg-white shadow-xl rounded-xl border border-slate-200 max-h-72 overflow-y-auto custom-scrollbar z-50 animate-in fade-in zoom-in-95 duration-100"
            >
                {filteredItems.length === 0 ? (
                    <div className="p-4 text-center text-slate-400 text-sm">
                        {inputVal ? 'Aucun article trouvé' : 'Scannez un code ou tapez pour rechercher...'}
                    </div>
                ) : (
                    <ul className="py-1">
                        {filteredItems.map(item => (
                            <li key={item.code}>
                                <button
                                  type="button"
                                  onClick={() => selectItem(item)}
                                  className="w-full text-left px-4 py-2.5 hover:bg-indigo-50 transition-colors flex justify-between items-center group border-b border-slate-50 last:border-0"
                                >
                                    <div className="min-w-0 flex-1 mr-3">
                                        <div className="font-bold font-mono text-slate-800 group-hover:text-indigo-700 text-sm truncate">{item.code}</div>
                                        <div className="text-xs text-slate-500 truncate max-w-xs">{item.designation}</div>
                                    </div>
                                    <div className="flex-shrink-0">
                                       <span className="text-[10px] font-bold px-2 py-1 bg-slate-100 rounded text-slate-600 whitespace-nowrap">Stock: {item.expectedQuantity}</span>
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
  );
};