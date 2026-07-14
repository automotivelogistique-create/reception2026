import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Scan, ChevronDown } from 'lucide-react';
import { ReconciliationStatus } from '../types';

interface UnifiedSearchScanProps {
  articles: ReconciliationStatus[];
  onSelectArticle: (article: ReconciliationStatus) => void;
  onBarcodeDetect?: (raw: string) => void;
  disabled: boolean;
}

export const UnifiedSearchScan: React.FC<UnifiedSearchScanProps> = ({
  articles,
  onSelectArticle,
  onBarcodeDetect,
  disabled
}) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredArticles = useMemo(() => {
    if (!query.trim()) return [];
    const cleanQuery = query.toLowerCase();
    return articles.filter(
      (art) =>
        art.item.code.toLowerCase().includes(cleanQuery) ||
        art.item.designation.toLowerCase().includes(cleanQuery)
    );
  }, [articles, query]);

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative flex items-center">
        <div className="absolute left-4 text-slate-400 pointer-events-none">
          <Scan size={20} />
        </div>
        <input
          type="text"
          value={query}
          disabled={disabled}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            const val = e.target.value;
            if (val.includes(';') && onBarcodeDetect) {
              onBarcodeDetect(val);
              setQuery('');
              setIsOpen(false);
              return;
            }
            setQuery(val);
            setIsOpen(true);
          }}
          placeholder="Code;Ordre;Qté ou Recherche..."
          className="w-full pl-12 pr-10 py-3.5 bg-slate-100 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition disabled:opacity-50"
        />
        <div className="absolute right-4 text-slate-400 pointer-events-none">
          <ChevronDown size={18} />
        </div>
      </div>

      {isOpen && filteredArticles.length > 0 && (
        <div className="absolute left-0 right-0 mt-1.5 max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl z-50 divide-y divide-slate-100">
          {filteredArticles.map((article, idx) => (
            <button
              key={`${article.item.code}-${idx}`}
              type="button"
              onClick={() => {
                onSelectArticle(article);
                setQuery('');
                setIsOpen(false);
              }}
              className="w-full text-left px-4 py-3 hover:bg-slate-50 flex justify-between items-center transition"
            >
              <div className="flex flex-col min-w-0 pr-4">
                <span className="font-mono font-bold text-sm text-slate-900 truncate">
                  {article.item.code}
                </span>
                <span className="text-xs text-slate-500 truncate max-w-xs md:max-w-md">
                  {article.item.designation}
                </span>
              </div>
              <span className="flex-shrink-0 text-[11px] font-bold bg-slate-100 text-slate-600 px-2.5 py-1 rounded-md font-mono">
                Stock: {article.item.expectedQuantity}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};