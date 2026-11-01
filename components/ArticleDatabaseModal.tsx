import React, { useState } from 'react';
import { X, Upload, Plus, Save, Trash2, Database, Search, AlertTriangle } from 'lucide-react';
import * as XLSX from 'xlsx';
import { Article } from '../types';
import { useToast } from '../components/Toast';

interface Props {
  articles: Article[];
  onUpdate: (articles: Article[]) => void;
  onClose: () => void;
}

export const ArticleDatabaseModal: React.FC<Props> = ({ articles, onUpdate, onClose }) => {
  const [localArticles, setLocalArticles] = useState<Article[]>(articles);
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  
  // New Article Form
  const [newCode, setNewCode] = useState('');
  const [newWeight, setNewWeight] = useState('');

  const checkDuplicate = (code: string, list: Article[]) => {
      return list.some(a => a.code.toLowerCase() === code.toLowerCase());
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws, { header: 1 });

        const newItems: Article[] = [];
        const duplicates: string[] = [];

        // Assume Row 0 is header. Format: [Code, Poids]
        for (let i = 1; i < data.length; i++) {
            const row: any = data[i];
            if (row && row.length >= 2) {
                const code = String(row[0]).trim();
                const weight = parseFloat(row[1]) || 0;
                
                if (code) {
                    if (checkDuplicate(code, localArticles) || newItems.some(ni => ni.code === code)) {
                        duplicates.push(code);
                    } else {
                        newItems.push({ code, weight });
                    }
                }
            }
        }

        if (duplicates.length > 0) {
            setError(`${duplicates.length} articles ignorés car les codes existent déjà (ex: ${duplicates[0]}).`);
        } else {
            setError(null);
        }

        const merged = [...localArticles, ...newItems];
        setLocalArticles(merged);
        
        if (newItems.length > 0) {
            toast(`${newItems.length} articles ajoutés avec succès.`, 'success');
        }
      } catch (err) {
        console.error(err);
        toast("Erreur lors de l'import.", 'error');
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleAddManual = (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);
      if (!newCode || !newWeight) return;
      
      if (checkDuplicate(newCode, localArticles)) {
          setError(`Erreur: L'article avec le code "${newCode}" existe déjà !`);
          return;
      }

      const weightVal = parseFloat(newWeight);
      const newItem = { code: newCode, weight: weightVal };
      
      setLocalArticles([...localArticles, newItem]);
      setNewCode('');
      setNewWeight('');
  };

  const handleDelete = (code: string) => {
      if(confirm('Supprimer cet article ?')) {
          setLocalArticles(localArticles.filter(a => a.code !== code));
      }
  };

  const handleSave = () => {
      onUpdate(localArticles);
      onClose();
  };

  const filtered = localArticles.filter(a => a.code.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-100 text-indigo-600 rounded-lg">
                <Database size={20} />
            </div>
            <h3 className="font-bold text-slate-800 text-lg">Base de Données Articles</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 hover:bg-slate-200 rounded-full">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 custom-scrollbar">
            
            {/* Error Display */}
            {error && (
                <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2 text-rose-700 text-sm">
                    <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" />
                    <span>{error}</span>
                </div>
            )}

            {/* Import Section */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-6">
                <h4 className="text-sm font-bold text-slate-700 mb-3 flex items-center gap-2">
                    <Upload size={16} /> Import Excel
                </h4>
                <div className="flex items-center gap-4">
                     <label className="flex-1 cursor-pointer">
                        <div className="flex items-center justify-center gap-2 px-4 py-2 bg-white border border-slate-300 border-dashed rounded-lg hover:bg-slate-50 transition-colors text-slate-600 text-sm">
                            <Upload size={16} />
                            <span>Choisir fichier (Colonnes: Code, Poids)</span>
                        </div>
                        <input type="file" accept=".xlsx, .csv" onChange={handleFileUpload} className="hidden" />
                     </label>
                </div>
            </div>

            {/* Manual Add */}
            <form onSubmit={handleAddManual} className="flex gap-3 mb-6 items-end">
                <div className="flex-1">
                    <label className="block text-xs font-bold text-slate-500 mb-1">Code Article</label>
                    <input 
                        type="text" 
                        value={newCode}
                        onChange={e => setNewCode(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                        placeholder="Ex: 03CB1987B"
                    />
                </div>
                <div className="w-32">
                    <label className="block text-xs font-bold text-slate-500 mb-1">Poids (kg)</label>
                    <input 
                        type="number" 
                        step="0.01"
                        value={newWeight}
                        onChange={e => setNewWeight(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                        placeholder="0.00"
                    />
                </div>
                <button type="submit" className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-bold flex items-center gap-2">
                    <Plus size={18} />
                    <span>Ajouter</span>
                </button>
            </form>

            {/* List */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-50 px-4 py-2 border-b border-slate-200 flex justify-between items-center">
                    <span className="text-xs font-bold text-slate-500 uppercase">{localArticles.length} Articles en base</span>
                    <div className="relative w-48">
                        <Search size={14} className="absolute top-2 left-2 text-slate-400"/>
                        <input 
                            type="text" 
                            value={search} 
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Rechercher..."
                            className="w-full pl-7 pr-2 py-1 text-xs border border-slate-200 rounded-md"
                        />
                    </div>
                </div>
                <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-slate-500 font-medium text-xs uppercase">
                        <tr>
                            <th className="px-4 py-2">Code</th>
                            <th className="px-4 py-2 text-right">Poids (kg)</th>
                            <th className="px-4 py-2 text-center">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {filtered.length === 0 ? (
                            <tr><td colSpan={3} className="p-4 text-center text-slate-400">Aucun article.</td></tr>
                        ) : (
                            filtered.map((article) => (
                                <tr key={article.code} className="hover:bg-slate-50">
                                    <td className="px-4 py-2 font-mono font-bold text-slate-700">{article.code}</td>
                                    <td className="px-4 py-2 text-right">{article.weight.toFixed(2)}</td>
                                    <td className="px-4 py-2 text-center">
                                        <button onClick={() => handleDelete(article.code)} className="text-slate-400 hover:text-rose-600">
                                            <Trash2 size={16} />
                                        </button>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

        </div>

        <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-3">
            <button onClick={onClose} className="px-4 py-2 text-slate-500 hover:bg-slate-200 rounded-lg font-medium">Annuler</button>
            <button onClick={handleSave} className="px-6 py-2 bg-indigo-600 text-white rounded-lg font-bold hover:bg-indigo-700 shadow-lg shadow-indigo-200 flex items-center gap-2">
                <Save size={18} />
                <span>Enregistrer & Fermer</span>
            </button>
        </div>
      </div>
    </div>
  );
};

export default ArticleDatabaseModal;