import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { X, Truck, Calendar, FileText, Check, Loader2, User } from 'lucide-react';
import { SessionMetadata, InvoiceItem, AppMode, Client, Supplier } from '../types';
import { ImportInvoice } from './ImportInvoice';
import { ExportTemplate } from './ExportTemplate';
import { useAuth } from '../AuthContext';
import { ManualEntryTable } from './ManualEntryTable';
import { useToast } from '../components/Toast';

interface Props {
    mode: AppMode;
    clients: Client[];
    suppliers: Supplier[];
    onClose: () => void;
    onCreate: (meta: SessionMetadata, items: InvoiceItem[]) => void;
}

export const CreateSessionModal: React.FC<Props & { canImport: boolean }> = ({ mode, clients, suppliers, onClose, onCreate, canImport }) => {
    const { systemConfig, generateReference, generateDeliveryReference } = useAuth();
    const { toast } = useToast();
    // Config based on mode
    const isDelivery = mode === 'DELIVERY';
    const title = isDelivery ? "Nouvelle Expédition" : "Nouvelle Réception";
    const thirdPartyLabel = isDelivery ? "Client" : "Fournisseur";
    
    // Derived lists
    const availablePartners = isDelivery ? clients : suppliers;
    const partnerNames = availablePartners.length > 0 ? availablePartners.map(p => p.name) : ["Défaut"];

    const refLabel = isDelivery ? "Réf. Commande / OF" : "Réf. Réception / BL";
    const dateLabel = isDelivery ? "Date d'Expédition" : "Date de Réception";
    const fileLabel = isDelivery ? "Fichier Ordre de Fabrication / Commande" : "Fichier de Réception / Facture";
    const btnColor = isDelivery ? "bg-sky-600 hover:bg-sky-700 shadow-sky-200" : "bg-indigo-600 hover:bg-indigo-700 shadow-indigo-200";

    const [thirdParty, setThirdParty] = useState(partnerNames[0]);
    const [reference, setReference] = useState('');
    const [externalDocumentRef, setExternalDocumentRef] = useState('');
    const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
    
    // Data Entry Modes
    const [inputMode, setInputMode] = useState<'IMPORT' | 'MANUAL'>('IMPORT');
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [manualItems, setManualItems] = useState<InvoiceItem[]>([]);
    
    const [isProcessing, setIsProcessing] = useState(false);

    useEffect(() => {
        if (!isDelivery) {
            const paddedCounter = String(systemConfig.receptionCounter).padStart(4, '0');
            const previewRef = `${systemConfig.receptionPrefix}-${paddedCounter}`;
            setReference(previewRef);
        } else {
            const counter = systemConfig.deliveryCounter || 1;
            const prefix = systemConfig.deliveryPrefix || 'BL';
            const paddedCounter = String(counter).padStart(4, '0');
            const previewRef = `${prefix}-${paddedCounter}`;
            setReference(previewRef);
        }
    }, [isDelivery, systemConfig]);

    // Reset default list if mode changes
    useEffect(() => {
        if (availablePartners.length > 0) {
            setThirdParty(availablePartners[0].name);
        }
    }, [mode, availablePartners]);

    const processExcelFile = (file: File): Promise<InvoiceItem[]> => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (evt) => {
                try {
                    const bstr = evt.target?.result;
                    const wb = XLSX.read(bstr, { type: 'binary' });
                    const wsname = wb.SheetNames[0];
                    const ws = wb.Sheets[wsname];
                    const data = XLSX.utils.sheet_to_json(ws, { header: 1 });
                    
                    const itemMap = new Map<string, InvoiceItem>();

                    // Start from index 1 to skip header
                    for (let i = 1; i < data.length; i++) {
                        const row: any = data[i];
                        if (row && row.length >= 2) {
                            const code = String(row[0] || '').trim();
                            const designation = String(row[1] || '').trim();
                            const qty = parseInt(row[2]) || 0;
                            const location = String(row[3] || '').trim();
                            
                            const orderNumber = ''; // Not in Excel
                            const colis = ''; // Not in Excel

                            if (code) {
                                const compositeKey = `${code}|${orderNumber}`;

                                if (itemMap.has(compositeKey)) {
                                    const existing = itemMap.get(compositeKey)!;
                                    existing.expectedQuantity += qty;
                                } else {
                                    itemMap.set(compositeKey, {
                                        code,
                                        designation,
                                        expectedQuantity: qty,
                                        orderNumber: orderNumber,
                                        colis,
                                        location: location
                                    });
                                }
                            }
                        }
                    }
                    resolve(Array.from(itemMap.values()));
                } catch (err) {
                    reject(err);
                }
            };
            reader.onerror = (err) => reject(err);
            reader.readAsBinaryString(file);
        });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if(!reference) return;
        
        setIsProcessing(true);

        try {
            let items: InvoiceItem[] = [];

            if (inputMode === 'IMPORT') {
                if (selectedFile) {
                    items = await processExcelFile(selectedFile);
                } else {
                    if (!confirm("Attention : Aucun fichier de référence sélectionné. Voulez-vous continuer avec une liste vide ?")) {
                        setIsProcessing(false);
                        return;
                    }
                }
            } else {
                if (manualItems.length === 0) {
                    toast("Le tableau manuel doit contenir au moins une ligne valide.", 'warning');
                    setIsProcessing(false);
                    return;
                }
                items = manualItems;
            }

            let finalReference = reference;
            if (!isDelivery) {
                const generated = await generateReference();
                const paddedCounter = String(systemConfig.receptionCounter).padStart(4, '0');
                const previewRef = `${systemConfig.receptionPrefix}-${paddedCounter}`;
                if (reference === previewRef) {
                    finalReference = generated;
                } else {
                    finalReference = reference;
                }
            } else {
                const generated = await generateDeliveryReference();
                const counter = systemConfig.deliveryCounter || 1;
                const prefix = systemConfig.deliveryPrefix || 'BL';
                const paddedCounter = String(counter).padStart(4, '0');
                const previewRef = `${prefix}-${paddedCounter}`;
                if (reference === previewRef) {
                    finalReference = generated;
                } else {
                    finalReference = reference;
                }
            }

            onCreate({
                id: Date.now().toString(),
                reference: finalReference,
                externalDocumentRef: !isDelivery && externalDocumentRef.trim() ? externalDocumentRef.trim() : undefined,
                thirdParty: thirdParty,
                date,
                status: 'DRAFT',
                mode: mode,
                items: items,
                scannedItems: []
            }, items);

        } catch (error) {
            console.error("Error processing file", error);
            toast("Erreur lors de la lecture du fichier Excel. Vérifiez le format (Code, Ordre, Qté).", 'error');
            setIsProcessing(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                    <h3 className="font-bold text-slate-800 text-lg">{title}</h3>
                    {!isProcessing && (
                        <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 hover:bg-slate-200 rounded-full transition-colors">
                            <X size={20} />
                        </button>
                    )}
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-5">
                    
                    {/* Third Party (Supplier or Customer) */}
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{thirdPartyLabel}</label>
                        <div className="relative">
                            {isDelivery ? (
                                <User className="absolute top-3 left-3 text-slate-400" size={18} />
                            ) : (
                                <Truck className="absolute top-3 left-3 text-slate-400" size={18} />
                            )}
                            <select 
                                value={thirdParty}
                                onChange={(e) => setThirdParty(e.target.value)}
                                disabled={isProcessing}
                                className="block w-full pl-10 pr-3 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 appearance-none text-slate-700 font-medium disabled:bg-slate-50 disabled:text-slate-400"
                            >
                                {partnerNames.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                        </div>
                        {availablePartners.length === 0 && (
                            <p className="text-xs text-rose-500 mt-1">Aucun {thirdPartyLabel.toLowerCase()} trouvé.</p>
                        )}
                    </div>

                    {/* Reference */}
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{refLabel}</label>
                        <div className="relative">
                            <FileText className="absolute top-3 left-3 text-slate-400" size={18} />
                            <input 
                                type="text"
                                value={reference}
                                onChange={(e) => setReference(e.target.value)}
                                disabled={isProcessing || !isDelivery}
                                placeholder="Ex: 2025-00124"
                                className={`block w-full pl-10 pr-3 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 text-slate-700 font-medium ${!isDelivery ? "bg-slate-100 font-mono text-slate-500 cursor-not-allowed" : "disabled:bg-slate-50"}`}
                                required
                            />
                        </div>
                    </div>

                    {/* External Document Ref for Reception */}
                    {!isDelivery && (
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Réf. Document Fournisseur / BL (Optionnel)</label>
                            <div className="relative">
                                <FileText className="absolute top-3 left-3 text-slate-400" size={18} />
                                <input 
                                    type="text"
                                    value={externalDocumentRef}
                                    onChange={(e) => setExternalDocumentRef(e.target.value)}
                                    disabled={isProcessing}
                                    placeholder="Ex: BL-40592"
                                    className="block w-full pl-10 pr-3 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 text-slate-700 font-medium disabled:bg-slate-50"
                                />
                            </div>
                        </div>
                    )}

                    {/* Date */}
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{dateLabel}</label>
                        <div className="relative">
                            <Calendar className="absolute top-3 left-3 text-slate-400" size={18} />
                            <input 
                                type="date"
                                value={date}
                                onChange={(e) => setDate(e.target.value)}
                                disabled={isProcessing}
                                className="block w-full pl-10 pr-3 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 text-slate-700 font-medium disabled:bg-slate-50"
                            />
                        </div>
                    </div>
                    
                    {/* Data Entry Selection */}
                    <div className="pt-2 border-t border-slate-50">
                        <div className="flex justify-between items-center mb-3">
                            <label className="block text-xs font-bold text-slate-500 uppercase">{fileLabel}</label>
                            {inputMode === 'IMPORT' && <ExportTemplate mode={mode} />}
                        </div>

                        {canImport && (
                            <div className="flex bg-slate-100 p-1 rounded-lg mb-4">
                                <button
                                    type="button"
                                    onClick={() => setInputMode('IMPORT')}
                                    className={`flex-1 py-1.5 text-sm font-bold rounded-md transition-all ${inputMode === 'IMPORT' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500 hover:text-slate-700'}`}
                                >
                                    Import Fichier
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setInputMode('MANUAL')}
                                    className={`flex-1 py-1.5 text-sm font-bold rounded-md transition-all ${inputMode === 'MANUAL' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500 hover:text-slate-700'}`}
                                >
                                    Saisie Manuelle
                                </button>
                            </div>
                        )}

                        {inputMode === 'IMPORT' ? (
                            <div>
                                <ImportInvoice 
                                    onFileSelect={setSelectedFile}
                                    selectedFile={selectedFile}
                                />
                                <div className="text-[10px] text-slate-500 mt-2 p-2 bg-slate-50 rounded border border-slate-100">
                                    <strong>Format Attendu (Excel) :</strong><br/>
                                    Code | Désignation | Quantité | Emplacement
                                </div>
                            </div>
                        ) : (
                            <ManualEntryTable items={manualItems} onChange={setManualItems} />
                        )}
                    </div>

                    <button
                        type="submit"
                        disabled={isProcessing}
                        className={`w-full py-3 px-4 text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2 mt-4 disabled:opacity-50 ${btnColor}`}
                    >
                        {isProcessing ? (
                            <>
                                <Loader2 size={20} className="animate-spin" />
                                <span>Traitement en cours...</span>
                            </>
                        ) : (
                            <>
                                <Check size={20} />
                                <span>Créer la Session</span>
                            </>
                        )}
                    </button>
                </form>
            </div>
        </div>
    );
};