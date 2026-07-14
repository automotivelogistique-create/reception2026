import React, { useMemo } from 'react';
import { Client, ScannedItem, Article } from '../types';
import { X, Printer } from 'lucide-react';

interface Props {
  onClose: () => void;
  client: Client;
  paletteNumber: string;
  referenceFacture: string;
  scannedItems: ScannedItem[];
  articlesDb: Article[];
  senderInfo?: { name: string; address: string; phone: string };
}

export const PackingList: React.FC<Props> = ({ 
    onClose, 
    client, 
    paletteNumber, 
    referenceFacture, 
    scannedItems,
    articlesDb,
    senderInfo = {
        name: "GD Tunisie",
        address: "Km 01 Rte Latrache\nBir Bouregba",
        phone: "00216 72 316 968"
    }
}) => {
  
  // Group logic for the table
  const tableRows = useMemo(() => {
    // Filter items for this palette only
    const paletteItems = scannedItems.filter(i => i.paletteId === paletteNumber);
    const groups = new Map<string, { code: string, order: string, qty: number, count: number }>();

    paletteItems.forEach(item => {
        const key = `${item.code}|${item.orderNumber || ''}`;
        if (!groups.has(key)) {
            groups.set(key, { 
                code: item.code, 
                order: item.orderNumber || '', 
                qty: 0, 
                count: 0 
            });
        }
        const g = groups.get(key)!;
        g.qty += item.quantity;
        g.count += 1; // Assuming 1 scan = 1 colis/box usually, or adjust logic if quantity per scan > 1
    });

    return Array.from(groups.values()).map(g => {
        const article = articlesDb.find(a => a.code === g.code);
        const weightPerUnit = article ? article.weight : 0;
        const totalWeight = weightPerUnit * g.qty;
        
        // Logic: If multiple scans, is it multiple boxes? 
        // Let's assume standard logic: 1 line in scan = 1 entry here? 
        // Or aggregate? The prompt implies aggregation.
        // Let's calculate "Qté per Colis" as Average if multiple?
        // To simplify matching the image:
        // Colli = Number of scans involved for this Code+Order.
        // Qty Total = Sum of quantity.
        // Weight = Total Weight.

        return {
            reference: g.code,
            colis: g.count, // Number of physical scans/boxes
            qtyPerColis: Math.round(g.qty / g.count), // Average
            qtyTotal: g.qty,
            orderNumber: g.order,
            weight: totalWeight
        };
    });
  }, [scannedItems, paletteNumber, articlesDb]);

  const totals = tableRows.reduce((acc, row) => ({
      colis: acc.colis + row.colis,
      weight: acc.weight + row.weight
  }), { colis: 0, weight: 0 });

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-[100] bg-slate-900/80 flex justify-center overflow-y-auto">
      
      {/* Print Controls (Hidden when printing) */}
      <div className="fixed top-4 right-4 flex gap-2 print:hidden z-50">
          <button onClick={handlePrint} className="bg-sky-600 text-white px-4 py-2 rounded-lg font-bold flex items-center gap-2 shadow-lg hover:bg-sky-700">
              <Printer size={20} /> Imprimer
          </button>
          <button onClick={onClose} className="bg-white text-slate-800 px-4 py-2 rounded-lg font-bold shadow-lg hover:bg-slate-100">
              Fermer
          </button>
      </div>

      {/* A4 Paper Container */}
      <div className="bg-white w-[210mm] min-h-[297mm] p-[10mm] my-8 shadow-2xl print:shadow-none print:m-0 print:w-full text-black font-sans leading-tight">
          
          {/* Header */}
          <div className="text-center mb-6 relative">
              <h1 className="text-3xl font-bold uppercase tracking-wide border-b-2 border-black inline-block pb-1">Liste de Colisage</h1>
              <div className="absolute top-0 right-0 text-sm">
                  <p>{new Date().toLocaleDateString()}</p>
                  <p>1/1</p>
              </div>
          </div>

          {/* Info Boxes grid */}
          <div className="grid grid-cols-2 border-2 border-black mb-6">
              
              {/* Sender */}
              <div className="border-r-2 border-black p-2">
                  <div className="text-xs font-bold uppercase mb-2 text-center border-b border-black pb-1">Expéditeur / Mettente</div>
                  <div className="text-sm font-bold">{senderInfo.name}</div>
                  <div className="text-sm whitespace-pre-line">{senderInfo.address}</div>
                  <div className="text-sm mt-2 font-bold">TEL : {senderInfo.phone}</div>
              </div>

              {/* Palette Number */}
              <div className="p-0 flex flex-col">
                  <div className="text-xs font-bold uppercase text-center border-b-2 border-black p-1">Palette N°</div>
                  <div className="flex-1 flex items-center justify-center text-6xl font-bold">
                      {paletteNumber.replace('PAL-', '')}
                  </div>
              </div>

              {/* Receiver */}
              <div className="border-t-2 border-r-2 border-black p-2">
                   <div className="text-xs font-bold uppercase mb-2 text-center border-b border-black pb-1">Destinataire / Destinatario</div>
                   <div className="text-sm font-bold">{client.name}</div>
                   <div className="text-sm whitespace-pre-line">{client.address}</div>
                   <div className="text-sm mt-2">TEL: {client.phone}</div>
              </div>

              {/* Reference & Prepared By */}
              <div className="flex flex-col">
                  <div className="border-t-2 border-black p-1 text-center">
                      <div className="text-xs font-bold uppercase">Référence Facture</div>
                      <div className="text-xl font-bold mt-1">{referenceFacture}</div>
                  </div>
                  <div className="border-t-2 border-black flex-1 p-1">
                      <div className="text-xs font-bold uppercase text-center mb-4">Préparer Par</div>
                      {/* Space for signature or name */}
                  </div>
              </div>
          </div>

          {/* Table */}
          <table className="w-full border-2 border-black text-sm mb-4">
              <thead>
                  <tr className="bg-gray-100">
                      <th className="border-b border-r border-black p-2 w-1/4">Référence</th>
                      <th className="border-b border-r border-black p-2 text-center">N° di colli<br/>Nombre de Colis</th>
                      <th className="border-b border-r border-black p-2 text-center">Q.ta per coli<br/>Qte.par colis</th>
                      <th className="border-b border-r border-black p-2 text-center">Q.tà Total<br/>Qte Total</th>
                      <th className="border-b border-r border-black p-2 text-center">Numéro Ordre<br/>N° commande</th>
                      <th className="border-b border-black p-2 text-right">Poids (Kg)</th>
                  </tr>
              </thead>
              <tbody>
                  {tableRows.map((row, idx) => (
                      <tr key={idx} className="border-b border-black last:border-0">
                          <td className="border-r border-black p-2 font-bold">{row.reference}</td>
                          <td className="border-r border-black p-2 text-center">{row.colis}</td>
                          <td className="border-r border-black p-2 text-center">{row.qtyPerColis}</td>
                          <td className="border-r border-black p-2 text-center font-bold">{row.qtyTotal}</td>
                          <td className="border-r border-black p-2 text-center">{row.orderNumber}</td>
                          <td className="p-2 text-right">{row.weight.toFixed(2)}</td>
                      </tr>
                  ))}
                  {/* Empty rows filler if needed, or just let it be */}
              </tbody>
              <tfoot>
                  <tr className="bg-gray-100 font-bold">
                      <td className="border-t border-r border-black p-2">Totaux</td>
                      <td className="border-t border-r border-black p-2 text-center">{totals.colis}</td>
                      <td className="border-t border-r border-black p-2"></td>
                      <td className="border-t border-r border-black p-2"></td>
                      <td className="border-t border-r border-black p-2"></td>
                      <td className="border-t border-black p-2 text-right">{totals.weight.toFixed(2)}</td>
                  </tr>
              </tfoot>
          </table>

          {/* Commentaire */}
          <div className="border-2 border-black p-2 h-24">
              <span className="text-xs font-bold">Commentaire :</span>
          </div>

      </div>
    </div>
  );
};