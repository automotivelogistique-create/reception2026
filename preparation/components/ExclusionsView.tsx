import React, { useState, useRef } from 'react';
import { Ban, Plus, Trash2, Edit2, Search, Upload, Loader2, X, ArrowLeft } from 'lucide-react';
import * as XLSX from 'xlsx';
import { IgnoredMaterial } from '../types';

interface ExclusionsViewProps {
  ignoredMaterials: IgnoredMaterial[];
  onUpdateIgnoredMaterials: (materials: IgnoredMaterial[]) => void;
}

export const ExclusionsView: React.FC<ExclusionsViewProps> = ({ 
  ignoredMaterials, 
  onUpdateIgnoredMaterials 
}) => {
  const [newCode, setNewCode] = useState('');
  const [newDesignation, setNewDesignation] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [selectedCodes, setSelectedCodes] = useState<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editDesignation, setEditDesignation] = useState('');
  const [editingAllSelected, setEditingAllSelected] = useState(false);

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

  const handleRemoveSingle = (code: string) => {
    onUpdateIgnoredMaterials(ignoredMaterials.filter(m => m.code !== code));
    setSelectedCodes(prev => { const next = new Set(prev); next.delete(code); return next; });
  };

  const handleRemoveSelected = () => {
    if (selectedCodes.size === 0) return;
    onUpdateIgnoredMaterials(ignoredMaterials.filter(m => !selectedCodes.has(m.code)));
    setSelectedCodes(new Set());
  };

  const toggleSelect = (code: string) => {
    setSelectedCodes(prev => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedCodes.size === filteredMaterials.length) {
      setSelectedCodes(new Set());
    } else {
      setSelectedCodes(new Set(filteredMaterials.map(m => m.code)));
    }
  };

  const openEditDialog = () => {
    if (selectedCodes.size === 0) return;
    setEditingAllSelected(selectedCodes.size > 1);
    setEditDesignation('');
    setEditDialogOpen(true);
  };

  const handleEditSelected = () => {
    const desig = editDesignation.trim();
    if (!desig) return;
    onUpdateIgnoredMaterials(ignoredMaterials.map(m => 
      selectedCodes.has(m.code) ? { ...m, designation: desig } : m
    ));
    setEditDialogOpen(false);
    setSelectedCodes(new Set());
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
        let codeKey = keys.find(k => /code|ref|matiere|article|composant/i.test(k));
        let desigKey = keys.find(k => /designation|nom|description|libelle/i.test(k));
        if (!codeKey && keys.length >= 1) codeKey = keys[0];
        if (!desigKey && keys.length >= 2) desigKey = keys[1];
        const code = String(row[codeKey!] || '').trim().toUpperCase();
        const designation = String(row[desigKey || codeKey!] || '').trim();
        if (code) {
          imported.push({ code, designation: designation || '—', sourceFile: fileName, importedAt: now });
        }
      });

      const existingCodes = new Set(ignoredMaterials.map(m => m.code));
      const newMaterials = imported.filter(m => !existingCodes.has(m.code));
      if (newMaterials.length > 0) {
        onUpdateIgnoredMaterials([...ignoredMaterials, ...newMaterials]);
      }
    } catch (err) {
      console.error('Erreur import exclusions:', err);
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
    <div className="h-full overflow-hidden flex flex-col p-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-red-100 border border-red-200 shadow-sm">
            <Ban className="h-6 w-6 text-red-600" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900">Exclusions d'Import</h2>
            <p className="text-xs text-red-600 font-medium">Codes matières ignorés lors de l'import Excel</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-gray-400">
          <span className="font-bold text-gray-600">{ignoredMaterials.length}</span> code{ignoredMaterials.length > 1 ? 's' : ''} exclu{ignoredMaterials.length > 1 ? 's' : ''}
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 flex-1 overflow-hidden flex flex-col">
        {/* Toolbar */}
        <div className="p-4 border-b border-gray-100 space-y-3">
          {/* Add form */}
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

          {/* Actions row */}
          <div className="flex items-center justify-between flex-wrap gap-2">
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
                Importer Excel
              </button>
              <span className="text-xs text-gray-400 hidden sm:inline">.xlsx (Code, Désignation)</span>
            </div>

            {/* Batch actions */}
            {selectedCodes.size > 0 && (
              <div className="flex items-center gap-2 animate-in fade-in slide-in-from-right-2">
                <span className="text-xs font-bold text-gray-500 bg-gray-100 px-2 py-1 rounded">
                  {selectedCodes.size} sélectionné{selectedCodes.size > 1 ? 's' : ''}
                </span>
                <button
                  onClick={openEditDialog}
                  className="flex items-center gap-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2 py-1.5 rounded transition-colors"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  Désignation
                </button>
                <button
                  onClick={handleRemoveSelected}
                  className="flex items-center gap-1 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-2 py-1.5 rounded transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Supprimer
                </button>
              </div>
            )}
          </div>

          {/* Search + count */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
              {searchTerm ? `${filteredMaterials.length} sur ` : ''}{ignoredMaterials.length} élément{ignoredMaterials.length > 1 ? 's' : ''}
            </span>
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
              <input 
                type="text" 
                placeholder="Rechercher..." 
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setSelectedCodes(new Set()); }}
                className="pl-8 pr-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-500 w-48"
              />
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-y-auto custom-scrollbar bg-gray-50/50">
          {filteredMaterials.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400 p-8 text-center">
              <div className="p-4 rounded-full bg-gray-100 mb-3">
                <Ban className="h-10 w-10 opacity-30" />
              </div>
              <p className="text-sm font-medium text-gray-500">Aucun code exclu</p>
              <p className="text-xs text-gray-400 mt-1">Ajoutez des codes ci-dessus ou importez depuis Excel.</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-500 uppercase bg-gray-100/80 border-b border-gray-200 sticky top-0">
                  <th className="px-4 py-3 w-10">
                    <input 
                      type="checkbox"
                      checked={filteredMaterials.length > 0 && selectedCodes.size === filteredMaterials.length}
                      onChange={toggleSelectAll}
                      className="rounded border-gray-300 text-red-600 focus:ring-red-500"
                    />
                  </th>
                  <th className="px-4 py-3 font-semibold">Code matière</th>
                  <th className="px-4 py-3 font-semibold">Désignation</th>
                  <th className="px-4 py-3 font-semibold">Fichier source</th>
                  <th className="px-4 py-3 font-semibold w-14 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredMaterials.map((mat) => (
                  <tr 
                    key={mat.code} 
                    className={`bg-white hover:bg-red-50/50 transition-colors group ${selectedCodes.has(mat.code) ? 'bg-red-50/70' : ''}`}
                  >
                    <td className="px-4 py-3" onClick={() => toggleSelect(mat.code)}>
                      <input 
                        type="checkbox"
                        checked={selectedCodes.has(mat.code)}
                        onChange={() => {}}
                        className="rounded border-gray-300 text-red-600 focus:ring-red-500 pointer-events-none"
                      />
                    </td>
                    <td className="px-4 py-3 font-mono text-gray-800 font-medium text-xs">{mat.code}</td>
                    <td className="px-4 py-3 text-gray-600 text-xs">{mat.designation}</td>
                    <td className="px-4 py-3 text-xs" title={mat.importedAt ? new Date(mat.importedAt).toLocaleString('fr-FR') : ''}>
                      <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-medium ${mat.sourceFile === 'Manuel' ? 'bg-gray-100 text-gray-500' : 'bg-blue-50 text-blue-700'}`}>
                        {mat.sourceFile || '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button 
                        onClick={() => handleRemoveSingle(mat.code)}
                        className="text-gray-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100 p-1"
                        title="Retirer"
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

      {/* Edit dialog */}
      {editDialogOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl p-6 w-full max-w-md ring-1 ring-gray-200 animate-in fade-in zoom-in-95">
            <h3 className="font-bold text-gray-900 mb-4">
              {editingAllSelected 
                ? `Modifier la désignation de ${selectedCodes.size} éléments` 
                : 'Modifier la désignation'}
            </h3>
            <input
              type="text"
              value={editDesignation}
              onChange={(e) => setEditDesignation(e.target.value)}
              placeholder="Nouvelle désignation..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 mb-4"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setEditDialogOpen(false)} className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors">Annuler</button>
              <button onClick={handleEditSelected} disabled={!editDesignation.trim()} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50">Appliquer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
