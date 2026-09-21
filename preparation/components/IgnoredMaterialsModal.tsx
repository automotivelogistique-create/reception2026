import React, { useState, useRef } from 'react';
import { X, Plus, Trash2, Ban, Save, Search, Upload, FileSpreadsheet, Loader2 } from 'lucide-react';
import * as XLSX from 'xlsx';
import { IgnoredMaterial } from '../types';

interface IgnoredMaterialsModalProps {
  isOpen: boolean;
  onClose: () => void;
  ignoredMaterials: IgnoredMaterial[];
  onUpdateIgnoredMaterials: (materials: IgnoredMaterial[]) => void;
}

export const IgnoredMaterialsModal: React.FC<IgnoredMaterialsModalProps> = ({ 
  isOpen, 
  onClose, 
  ignoredMaterials, 
  onUpdateIgnoredMaterials 
}) => {
  const [newCode, setNewCode] = useState('');
  const [newDesignation, setNewDesignation] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const code = newCode.trim().toUpperCase();
    const designation = newDesignation.trim();
    if (code && !ignoredMaterials.some(m => m.code === code)) {
      onUpdateIgnoredMaterials([...ignoredMaterials, { code, designation: designation || '—', sourceFile: 'Manuel', importedAt: new Date().toISOString() }]);
      setNewCode('');
      setNewDesignation('');
    }
  };

  const handleRemove = (codeToRemove: string) => {
    onUpdateIgnoredMaterials(ignoredMaterials.filter(m => m.code !== codeToRemove));
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<any>(firstSheet, { defval: '' });

      const imported: IgnoredMaterial[] = [];
      const now = new Date().toISOString();
      const fileName = file.name;
      rows.forEach(row => {
        const keys = Object.keys(row);
        // Find code and designation columns intelligently
        let codeKey = keys.find(k => /code|ref|matiere|article|composant/i.test(k));
        let desigKey = keys.find(k => /designation|nom|description|libelle/i.test(k));

        // Fallback: first col = code, second col = designation
        if (!codeKey && keys.length >= 1) codeKey = keys[0];
        if (!desigKey && keys.length >= 2) desigKey = keys[1];

        const code = String(row[codeKey!] || '').trim().toUpperCase();
        const designation = String(row[desigKey || codeKey!] || '').trim();

        if (code) {
          imported.push({ code, designation: designation || '—', sourceFile: fileName, importedAt: now });
        }
      });

      // Merge with existing (skip duplicates by code)
      const existingCodes = new Set(ignoredMaterials.map(m => m.code));
      const newMaterials = imported.filter(m => !existingCodes.has(m.code));
      
      if (newMaterials.length > 0) {
        onUpdateIgnoredMaterials([...ignoredMaterials, ...newMaterials]);
      }
    } catch (err) {
      console.error('Erreur import Excel exclusions:', err);
      alert('Erreur lors de la lecture du fichier Excel.');
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const filteredMaterials = ignoredMaterials.filter(m => 
    m.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
    m.designation.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col ring-1 ring-gray-200">
        
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-100 bg-red-50">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-white border border-red-100 shadow-sm">
              <Ban className="h-5 w-5 text-red-600" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900">Exclusions d'Import</h2>
              <p className="text-xs text-red-600 font-medium">Codes matières à ignorer lors de l'import</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1 hover:bg-white rounded-full transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 flex-1 overflow-hidden flex flex-col">
          
          {/* Add Form */}
          <form onSubmit={handleAdd} className="flex gap-2">
            <input 
              type="text" 
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              placeholder="Code matière..."
              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 font-mono"
              autoFocus
            />
            <input 
              type="text" 
              value={newDesignation}
              onChange={(e) => setNewDesignation(e.target.value)}
              placeholder="Désignation (optionnelle)"
              className="flex-[2] px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
            />
            <button 
              type="submit"
              disabled={!newCode.trim()}
              className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg text-sm font-bold transition-colors disabled:opacity-50"
            >
              <Plus className="h-5 w-5" />
            </button>
          </form>

          {/* Import Excel Button */}
          <div className="flex items-center gap-2">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImportExcel}
              accept=".xlsx,.xls"
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isImporting}
              className="flex items-center gap-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3 py-2 rounded-lg transition-colors disabled:opacity-50"
            >
              {isImporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              Importer depuis Excel
            </button>
            <span className="text-xs text-gray-400">Format: .xlsx (colonnes: Code, Désignation)</span>
          </div>

          <div className="border-t border-gray-100 pt-4 flex-1 flex flex-col overflow-hidden">
             <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Liste des exclus ({ignoredMaterials.length})</span>
                {ignoredMaterials.length > 5 && (
                    <div className="relative">
                        <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
                        <input 
                            type="text" 
                            placeholder="Filtrer..." 
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-7 pr-2 py-1 text-xs border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-red-500 w-40"
                        />
                    </div>
                )}
             </div>
             
             <div className="overflow-y-auto flex-1 pr-1 custom-scrollbar bg-gray-50 rounded-lg border border-gray-200 max-h-[400px]">
                {filteredMaterials.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-gray-400 p-4 text-center min-h-[150px]">
                        <Ban className="h-8 w-8 mb-2 opacity-20" />
                        <p className="text-xs">Aucun code exclu pour le moment.</p>
                    </div>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-gray-500 uppercase bg-gray-100/80 border-b border-gray-200 sticky top-0">
                        <th className="px-3 py-2 font-semibold">Code matière</th>
                        <th className="px-3 py-2 font-semibold">Désignation</th>
                        <th className="px-3 py-2 font-semibold w-10 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredMaterials.map((mat) => (
                        <tr key={mat.code} className="bg-white hover:bg-red-50/50 transition-colors group">
                          <td className="px-3 py-2 font-mono text-gray-800 font-medium text-xs">{mat.code}</td>
                          <td className="px-3 py-2 text-gray-600 text-xs">{mat.designation}</td>
                          <td className="px-3 py-2 text-right">
                            <button 
                              onClick={() => handleRemove(mat.code)}
                              className="text-gray-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100 p-1"
                              title="Retirer de la liste"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
             </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end">
          <button
            onClick={onClose}
            className="flex items-center gap-2 px-5 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium text-sm transition-all shadow-sm"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};