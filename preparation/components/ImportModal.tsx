
import React, { useState, useRef } from 'react';
import { X, Loader2, UploadCloud, FileSpreadsheet, AlertCircle, PackageCheck, ClipboardList, Ban } from 'lucide-react';
import { parseExcelOrders, parseExcelReceptions } from '../services/geminiService';
import { ManufacturingOrder, GlobalSettings, ReceptionData, IgnoredMaterial } from '../types';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (orders: ManufacturingOrder[]) => void;
  onImportReceptions: (data: ReceptionData[]) => void;
  ignoredMaterials: IgnoredMaterial[];
  onManageIgnored: () => void;
  globalSettings: GlobalSettings;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  onClose,
  onImport,
  onImportReceptions,
  ignoredMaterials,
  onManageIgnored,
  globalSettings
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // NEW: State to toggle import type
  const [importType, setImportType] = useState<'orders' | 'receptions'>('orders');

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setError(null);
  };

  // Helper for generating UUIDs safely
  const generateUUID = () => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      try { return crypto.randomUUID(); } catch (e) { }
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  };

  const handleSubmit = async () => {
    if (!selectedFile) return;

    setIsLoading(true);
    setError(null);

    try {
      if (importType === 'orders') {
        // --- EXISTING ORDER IMPORT LOGIC ---
        const data = await parseExcelOrders(selectedFile, ignoredMaterials.map(m => m.code), globalSettings);

        const newOrders: ManufacturingOrder[] = data.orders.map(orderData => {
          const totalLines = orderData.materials.length;
          // Use configurable time per line
          const estimatedTime = totalLines * globalSettings.timePerLine;

          return {
            id: generateUUID(),
            workOrderNumber: orderData.workOrderNumber || 'INCONNU',
            productCode: orderData.productCode || 'N/A',
            targetQuantity: orderData.targetQuantity || 0,
            status: 'pending',
            createdAt: new Date().toISOString(),
            estimatedTimeMinutes: estimatedTime,
            materials: orderData.materials.map(m => ({
              ...m,
              id: generateUUID(),
              pickedQuantity: 0, // Saisie par le préparateur
              replenishedQuantity: 0,
              history: [],
              receivedQuantity: 0, // Init new field
              packageNumber: '', // Init new field
              isValidated: false // Init new field
            })),
            timer: {
              seconds: 0,
              status: 'idle'
            },
            priority: 'normal',
            launchDate: orderData.launchDate, // New field from import
            uap: orderData.uap // New field from import
          };
        });

        onImport(newOrders);
      } else {
        // --- NEW RECEPTION IMPORT LOGIC ---
        const receptions = await parseExcelReceptions(selectedFile);
        onImportReceptions(receptions);
      }

      handleClose();
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Impossible de lire le fichier Excel.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    setSelectedFile(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    onClose();
  };

  const getRequiredColumnsText = () => {
    if (importType === 'receptions') return "Article, Quantité, Colis";

    let base = "Code Câble, Ordre N°, Qté Prod, Code Matière, Désignation, Qté, Emplacement";
    if (globalSettings.enableLaunchDate) {
      base += `, ${globalSettings.launchDateLabel || 'Date'}`;
    }
    base += `, ${globalSettings.uapLabel || 'UAP/Unité'}`;
    return base;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 transition-all">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col ring-1 ring-gray-200">
        <div className="flex items-center justify-between p-6 border-b border-gray-100 bg-gray-50/50">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg ${importType === 'orders' ? 'bg-green-100' : 'bg-blue-100'}`}>
              <FileSpreadsheet className={`h-6 w-6 ${importType === 'orders' ? 'text-green-600' : 'text-blue-600'}`} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">Importer Excel</h2>
              <p className="text-xs text-gray-500 mt-0.5">Sélectionnez le type de fichier</p>
            </div>
          </div>
          <button onClick={handleClose} className="text-gray-400 hover:text-gray-600 transition-colors p-1 hover:bg-gray-100 rounded-full">
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="p-6 space-y-4">

          {/* IMPORT TYPE TOGGLE */}
          <div className="grid grid-cols-2 gap-2 bg-gray-100 p-1 rounded-lg">
            <button
              onClick={() => { setImportType('orders'); setError(null); }}
              className={`flex items-center justify-center gap-2 py-2 rounded-md text-sm font-medium transition-all ${importType === 'orders'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
                }`}
            >
              <ClipboardList className="h-4 w-4" />
              Ordres de Fab.
            </button>
            <button
              onClick={() => { setImportType('receptions'); setError(null); }}
              className={`flex items-center justify-center gap-2 py-2 rounded-md text-sm font-medium transition-all ${importType === 'receptions'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
                }`}
            >
              <PackageCheck className="h-4 w-4" />
              Réceptions Hebdo
            </button>
          </div>

          {/* EXCLUSION BUTTON (Only for Orders) */}
          {importType === 'orders' && (
            <div className="flex justify-end">
              <button
                onClick={onManageIgnored}
                className="text-xs flex items-center gap-1.5 text-red-600 hover:text-red-800 bg-red-50 hover:bg-red-100 px-2 py-1.5 rounded transition-colors"
              >
                <Ban className="h-3.5 w-3.5" />
                Gérer les exclusions ({ignoredMaterials.length})
              </button>
            </div>
          )}

          <div
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all
                ${selectedFile
                ? (importType === 'orders' ? 'border-green-500 bg-green-50' : 'border-blue-500 bg-blue-50')
                : 'border-gray-300 hover:border-gray-400 hover:bg-gray-50'
              }
              `}
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".xlsx"
              className="hidden"
            />
            {selectedFile ? (
              <>
                <FileSpreadsheet className={`h-10 w-10 mb-3 ${importType === 'orders' ? 'text-green-600' : 'text-blue-600'}`} />
                <span className={`text-sm font-semibold line-clamp-1 ${importType === 'orders' ? 'text-green-900' : 'text-blue-900'}`}>{selectedFile.name}</span>
                <span className={`text-xs mt-1 ${importType === 'orders' ? 'text-green-600' : 'text-blue-600'}`}>{(selectedFile.size / 1024).toFixed(1)} KB</span>
              </>
            ) : (
              <>
                <UploadCloud className="h-10 w-10 text-gray-400 mb-3" />
                <span className="text-base font-medium text-gray-700">Cliquez pour sélectionner</span>
                <span className="text-xs text-gray-400 mt-1">Format supporté: .xlsx</span>
              </>
            )}
          </div>

          <div className={`text-xs p-3 rounded-lg border ${importType === 'orders' ? 'bg-green-50 text-green-800 border-green-100' : 'bg-blue-50 text-blue-800 border-blue-100'}`}>
            <p className="font-semibold mb-1">Colonnes requises :</p>
            <p>{getRequiredColumnsText()}</p>
          </div>

          {error && (
            <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-100 flex items-start gap-2">
              <AlertCircle className="h-5 w-5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="p-6 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
          <button
            onClick={handleClose}
            className="px-5 py-2.5 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 font-medium text-sm transition-all shadow-sm"
          >
            Annuler
          </button>
          <button
            onClick={handleSubmit}
            disabled={isLoading || !selectedFile}
            className={`flex items-center gap-2 px-6 py-2.5 text-white rounded-lg disabled:opacity-50 disabled:cursor-not-allowed font-medium text-sm transition-all shadow-md active:scale-95
                 ${importType === 'orders' ? 'bg-green-600 hover:bg-green-700' : 'bg-blue-600 hover:bg-blue-700'}
            `}
          >
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Importer'}
          </button>
        </div>
      </div>
    </div>
  );
};
