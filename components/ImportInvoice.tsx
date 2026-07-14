import React from 'react';
import { Upload, FileSpreadsheet, RefreshCw } from 'lucide-react';

interface ImportInvoiceProps {
  onFileSelect: (file: File) => void;
  selectedFile: File | null;
  className?: string;
}

export const ImportInvoice: React.FC<ImportInvoiceProps> = ({ onFileSelect, selectedFile, className }) => {
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onFileSelect(file);
  };

  return (
    <div className="relative">
      <input
        type="file"
        accept=".xlsx, .xls, .csv"
        onChange={handleFileUpload}
        className="hidden"
        id="invoice-upload"
      />
      <label
        htmlFor="invoice-upload"
        className={className || "flex items-center justify-center gap-2 px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl cursor-pointer transition-colors border border-slate-200 font-semibold"}
      >
        {selectedFile ? (
            <div className="flex items-center gap-2 text-emerald-600 truncate max-w-xs">
                <FileSpreadsheet size={18} className="flex-shrink-0" />
                <span className="truncate">{selectedFile.name}</span>
                <span className="text-xs bg-emerald-100 px-2 py-0.5 rounded-full text-emerald-700 ml-1">Prêt</span>
            </div>
        ) : (
            <div className="flex items-center gap-2">
                <Upload size={18} />
                <span>Sélectionner Fichier Excel</span>
            </div>
        )}
      </label>
      
      {selectedFile && (
        <button 
            type="button"
            onClick={(e) => {
                e.preventDefault();
                // We can't easily clear the input value programmatically without a ref, 
                // but we can prompt the file dialog again by clicking the label.
                // For now, this button just indicates change is possible.
                const input = document.getElementById('invoice-upload');
                input?.click();
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-indigo-600 rounded-full"
            title="Changer de fichier"
        >
            <RefreshCw size={14} />
        </button>
      )}
    </div>
  );
};