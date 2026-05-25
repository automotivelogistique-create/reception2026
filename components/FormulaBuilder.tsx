import React, { useState, useRef, useMemo } from 'react';
import { Save, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useToast } from '../components/Toast';

interface FormulaBuilderProps {
  onSave?: (name: string, type: string, formula: string) => void;
  fields?: string[];
}

const DEFAULT_FIELDS = [
  'Receptions_Completes',
  'Total_Receptions',
  'Delai_Moyen',
  'Cout_Transport',
  'Articles_Conformes',
  'Anomalies',
  'Quantite_Packing_List',
  'Quantite_Recue',
  'Quantite_Manquante',
  'Quantite_En_Plus',
  'Total_Lignes',
  'Lignes_Conformes',
  'Lignes_Ecart',
  'Lignes_Traitees'
];

const OPERATORS = ['+', '-', '*', '/', '(', ')'];

export const FormulaBuilder: React.FC<FormulaBuilderProps> = ({ onSave, fields = DEFAULT_FIELDS }) => {
  const [name, setName] = useState('');
  const [type, setType] = useState('Pourcentage');
  const [formula, setFormula] = useState('');
  const [cursorPos, setCursorPos] = useState<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { toast } = useToast();
  
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

  // Focus and Selection handling
  const handleSelect = (e: React.SyntheticEvent<HTMLTextAreaElement, Event>) => {
    setCursorPos(e.currentTarget.selectionStart);
  };

  const insertText = (text: string) => {
    if (textareaRef.current) {
      const start = textareaRef.current.selectionStart;
      const end = textareaRef.current.selectionEnd;
      const newFormula = formula.substring(0, start) + text + formula.substring(end);
      setFormula(newFormula);
      
      // Update cursor position after state tick
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.setSelectionRange(start + text.length, start + text.length);
          textareaRef.current.focus();
        }
      }, 0);
    } else {
      setFormula(prev => prev + text);
    }
  };

  // Validation logic
  const validation = useMemo(() => {
    if (!formula.trim()) return { isValid: false, message: 'La formule est vide.' };
    
    if (/[\\"'`]/.test(formula)) {
        return { isValid: false, message: 'Les chaînes de caractères ne sont pas autorisées.' };
    }
    
    // 1. Check variables
    const regex = /[a-zA-Z_]+/g;
    let match;
    const usedVars = new Set<string>();
    while ((match = regex.exec(formula)) !== null) {
      usedVars.add(match[0]);
    }
    
    for (const v of usedVars) {
      if (!fields.includes(v)) {
         return { isValid: false, message: `Variable inconnue : ${v}` };
      }
    }

    // 2. Syntax validation
    let testFormula = formula;
    for (const v of usedVars) {
       // Replace variables with '1' for syntax testing
       // Use global regex to replace all occurrences
       testFormula = testFormula.replace(new RegExp(`\\b${v}\\b`, 'g'), '1');
    }

    try {
      // eslint-disable-next-line no-new-func
      const fn = new Function(`return ${testFormula}`);
      fn();
      return { isValid: true, message: 'Formule valide' };
    } catch (e) {
      return { isValid: false, message: 'Syntaxe mathématique invalide' };
    }
  }, [formula]);

  const handleSave = () => {
    if (!name.trim()) {
        toast("Veuillez saisir un nom de KPI.", 'warning');
        return;
    }
    if (!validation.isValid) {
        toast("Veuillez corriger la formule avant de sauvegarder.", 'error');
        return;
    }
    if (onSave) {
        onSave(name, type, formula);
    }
    setSaveStatus('Formule enregistrée avec succès !');
    setTimeout(() => setSaveStatus(null), 3000);
    
    // Optional: reset form
    // setFormula('');
    // setName('');
  };

  return (
    <div className="bg-slate-50 border border-indigo-100 rounded-xl p-6 mt-8 shadow-sm">
      <h3 className="text-lg font-bold text-indigo-900 mb-1">Formula Builder</h3>
      <p className="text-xs font-medium text-indigo-700/70 mb-4 block">Définissez des formules personnalisées pour calculer vos KPI</p>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
        <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 ml-1">Nom du KPI</label>
            <input 
                type="text" 
                placeholder="Ex: Taux de Service Global" 
                value={name}
                onChange={e => setName(e.target.value)}
                className="w-full px-4 py-2 bg-white border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm font-medium text-slate-800" 
            />
        </div>
        <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 ml-1">Format / Type</label>
            <select 
                value={type}
                onChange={e => setType(e.target.value)}
                className="w-full px-4 py-2 bg-white border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm text-sm font-medium text-slate-800"
            >
            <option value="Pourcentage">Pourcentage (%)</option>
            <option value="Numerique">Numérique (Entier/Décimal)</option>
            <option value="Monetaire">Monétaire (€)</option>
            </select>
        </div>
      </div>

      {/* Editor UI */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm mb-5 focus-within:ring-2 focus-within:ring-indigo-500 focus-within:border-indigo-500 transition-all">
          <div className="bg-slate-50 border-b border-slate-200 p-4">
              <div className="mb-4">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center mb-2">
                       Champs Disponibles <span className="ml-2 font-normal text-slate-400 normal-case">(Cliquez pour insérer)</span>
                  </span>
                  <div className="flex flex-wrap gap-2">
                      {fields.map(f => (
                          <button 
                              key={f}
                              onClick={() => insertText(f)}
                              className="px-2.5 py-1 bg-white border border-indigo-200 text-indigo-700 rounded-md text-[13px] font-mono hover:bg-indigo-50 hover:border-indigo-300 hover:-translate-y-px transition-all shadow-sm flex items-center"
                          >
                              {f}
                          </button>
                      ))}
                  </div>
              </div>
              <div>
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">Opérateurs</span>
                  <div className="flex flex-wrap gap-2">
                      {OPERATORS.map(o => (
                          <button 
                              key={o}
                              onClick={() => insertText(` ${o} `)}
                              className="w-8 h-8 flex items-center justify-center bg-white border border-slate-300 text-slate-700 rounded-md text-sm font-mono font-bold hover:bg-slate-100 hover:-translate-y-px transition-all shadow-sm"
                          >
                              {o}
                          </button>
                      ))}
                  </div>
              </div>
          </div>

          <div className="relative">
            <textarea 
              ref={textareaRef}
              rows={4} 
              value={formula}
              onChange={e => setFormula(e.target.value)}
              onSelect={handleSelect}
              onKeyUp={handleSelect}
              onMouseUp={handleSelect}
              placeholder="Ex: (Receptions_Completes / Total_Receptions) * 100" 
              className="w-full px-4 py-4 outline-none font-mono text-[13px] resize-y bg-white text-slate-800 tracking-wide"
              spellCheck={false}
            />
          </div>
          
          <div className={`px-4 py-2.5 text-xs font-bold flex items-center gap-2 border-t ${validation.isValid ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : (formula.trim() ? 'bg-rose-50 text-rose-700 border-rose-100' : 'bg-slate-50 text-slate-500 border-slate-100')}`}>
              {validation.isValid ? <CheckCircle2 size={16} /> : (formula.trim() ? <AlertCircle size={16} /> : null)}
              {validation.message}
          </div>
      </div>
      
      <div className="flex items-center gap-4">
          <button 
              onClick={handleSave} 
              disabled={!validation.isValid || !name.trim()}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-bold px-5 py-2.5 rounded-lg text-sm transition-colors shadow-sm"
          >
              <Save size={18} /> Enregistrer la Formule
          </button>
          
          {saveStatus && (
              <span className="text-sm border border-emerald-200 bg-emerald-50 px-3 py-1.5 rounded-lg text-emerald-700 font-bold animate-in fade-in zoom-in duration-200 flex items-center gap-1.5 shadow-sm">
                  <CheckCircle2 size={16} /> {saveStatus}
              </span>
          )}
      </div>
    </div>
  );
};
