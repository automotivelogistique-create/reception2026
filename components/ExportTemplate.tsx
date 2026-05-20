import React from 'react';
import * as XLSX from 'xlsx';
import { Download } from 'lucide-react';
import { AppMode } from '../types';

interface ExportTemplateProps {
    mode: AppMode;
}

export const ExportTemplate: React.FC<ExportTemplateProps> = ({ mode }) => {
    const downloadTemplate = () => {
        // Define columns based on import logic in CreateSessionModal.tsx
        // Col 0: Code, Col 1: OrderNumber, Col 2: Qty, Col 3: Designation, Col 4: Colis, Col 5: Location
        const templateData = [
            {
                'Code': 'CABLE-001',
                'Désignation': 'Câble Électrique 1.5mm',
                'Quantité': 100,
                'Emplacement': 'A-01-01'
            }
        ];

        const worksheet = XLSX.utils.json_to_sheet(templateData);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Template');
        
        XLSX.writeFile(workbook, `Modele_Import_${mode === 'RECEPTION' ? 'Reception' : 'Livraison'}.xlsx`);
    };

    return (
        <button
            onClick={downloadTemplate}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg transition-colors border border-indigo-200 font-semibold text-sm"
        >
            <Download size={16} />
            <span>Télécharger Modèle</span>
        </button>
    );
};
