
import { read, utils } from 'xlsx';
import { GenerateOrdersResponse, GenerateOrderData, ReceptionData, GlobalSettings } from "../types";

// Helper to normalize header names: lowercase, strip accents, keep only a-z0-9
const normalizeHeader = (header: string): string => {
  return String(header || '')
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // Strip accents (è -> e)
    .replace(/[^a-z0-9]/g, ''); // Remove spaces, slashes, punctuation
};

// Helper to safely extract and clean string values
const cleanString = (val: any): string => {
  if (val === undefined || val === null) return '';
  return String(val).trim();
};

// Helper to strictly parse numbers and round to 3 decimals to avoid floating point noise
const parseQuantity = (val: any): number => {
  if (val === undefined || val === null || val === '') return 0;
  const str = String(val).trim();

  // 1. Remove any character that is NOT a digit, comma, dot, or minus.
  const numericCharsOnly = str.replace(/[^0-9.,-]/g, '');

  // 2. Replace comma with dot for JS float parsing
  const normalized = numericCharsOnly.replace(',', '.');

  const parsed = parseFloat(normalized);
  if (isNaN(parsed)) return 0;

  // 3. FORCE 3 DECIMAL PLACES ROUNDING
  return Math.round(parsed * 1000) / 1000;
};

// Helper to parse Excel dates (which can be numbers or strings) to YYYY-MM-DD string
const parseExcelDate = (val: any): string | undefined => {
  if (!val) return undefined;

  // Case 1: Excel Serial Number (e.g., 45200)
  if (typeof val === 'number') {
    const date = new Date(Math.round((val - 25569) * 86400 * 1000));
    // Check if valid date
    if (!isNaN(date.getTime())) {
      return date.toISOString().split('T')[0];
    }
  }

  // Case 2: String Date (e.g., "25/12/2024" or "2024-12-25")
  const str = String(val).trim();

  // Attempt standard JS parse
  const jsDate = new Date(str);
  if (!isNaN(jsDate.getTime())) {
    return jsDate.toISOString().split('T')[0];
  }

  // Attempt French format DD/MM/YYYY
  const frenchDateParts = str.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if (frenchDateParts) {
    const day = parseInt(frenchDateParts[1], 10);
    const month = parseInt(frenchDateParts[2], 10) - 1;
    const year = parseInt(frenchDateParts[3], 10);
    const frDate = new Date(year, month, day);
    if (!isNaN(frDate.getTime())) {
      const y = frDate.getFullYear();
      const m = String(frDate.getMonth() + 1).padStart(2, '0');
      const d = String(frDate.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }

  return undefined;
};

export const parseExcelOrders = async (file: File, ignoredCodes: string[] = [], globalSettings?: GlobalSettings): Promise<GenerateOrdersResponse> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        if (!data) throw new Error("Erreur de lecture du fichier");

        // Read the workbook
        const workbook = read(data, { type: 'array' });

        // Assume data is in the first sheet
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        // --- 1. Dynamic Header Detection ---
        // Convert to array of arrays to scan for the header row
        const aoa = utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
        let headerRowIndex = 0;

        // Scan first 20 rows to find the most likely header row
        for (let i = 0; i < Math.min(aoa.length, 20); i++) {
          const rowStr = aoa[i].map(cell => normalizeHeader(String(cell))).join(' ');
          let score = 0;
          // More permissive scoring
          if (rowStr.includes('ordre') || rowStr.includes('numero') || rowStr.includes('of')) score++;
          if (rowStr.includes('article') || rowStr.includes('reference') || rowStr.includes('code')) score++;
          if (rowStr.includes('matiere') || rowStr.includes('quantite') || rowStr.includes('qte') || rowStr.includes('composant')) score++;

          // If we find at least 2 matching keywords, assume this is the header row
          if (score >= 2) {
            headerRowIndex = i;
            break;
          }
        }

        // --- 2. Parse Data with Correct Header ---
        const rawRows = utils.sheet_to_json<any>(worksheet, { range: headerRowIndex, defval: "" });

        if (rawRows.length === 0) {
          throw new Error("Le fichier semble vide ou illisible.");
        }

        const orders: GenerateOrderData[] = [];
        let currentOrder: GenerateOrderData | null = null;

        // Create a Set for faster lookup of ignored codes (normalized if needed, here exact match on cleaned string)
        const ignoredSet = new Set(ignoredCodes);

        rawRows.forEach((row, index) => {
          const keys = Object.keys(row);

          // Helper to find value by matching keywords in headers
          // It searches for the FIRST key that matches ANY target keyword AND does NOT match ANY avoid keyword
          const getValue = (targetKeywords: string[], avoidKeywords: string[] = []) => {
            const key = keys.find(k => {
              const normalized = normalizeHeader(k);
              // Check if normalized header contains any of the target keywords
              const matchesTarget = targetKeywords.some(p => normalized.includes(p));
              // Check if normalized header contains any of the avoid keywords
              const matchesAvoid = avoidKeywords.length > 0 ? avoidKeywords.some(p => normalized.includes(p)) : false;

              return matchesTarget && !matchesAvoid;
            });
            return key ? row[key] : undefined;
          };

          // --- 3. Extract Order Header Info ---

          // Order Number
          const rawOrderNum = getValue(
            ['numerodordre', 'ordre', 'of', 'nocommande', 'numcommande', 'numero'],
            ['article', 'ref', 'matiere', 'quantite', 'designation']
          );

          // Product Code
          const rawProductCode = getValue(
            ['articlereferenceinterne', 'referenceinterne', 'interne', 'codearticle', 'articlereference', 'produit', 'cable', 'article', 'reference'],
            ['matiere', 'nom', 'qt', 'quantite', 'designation', 'materiaux', 'composant']
          );

          // Production Quantity
          const rawProdQty = getValue(
            ['quantiteaproduire', 'produire', 'qteprod', 'quantiteof', 'quantiteprevue', 'quantite'],
            ['reelle', 'matiere', 'materiel', 'composant']
          );

          // --- CUSTOM FIELDS EXTRACTION ---
          let rawLaunchDate = undefined;
          let rawUap = undefined;

          if (globalSettings?.enableLaunchDate) {
            const label = normalizeHeader(globalSettings.launchDateLabel || 'date');
            // Try specific label first, then generic keywords
            rawLaunchDate = getValue([label, 'date', 'lancement', 'livraison', 'debut'], ['creation', 'fin']);
          }

          if (globalSettings?.enableUap) {
            const label = normalizeHeader(globalSettings.uapLabel || 'uap');
            // Try specific label first, then generic keywords
            rawUap = getValue([label, 'uap', 'unite', 'ligne', 'chantier', 'atelier', 'secteur']);
          }
          // Always try to detect UAP/Unité column even without the setting
          if (!rawUap) {
            rawUap = getValue(['uap', 'unite', 'ligne', 'chantier', 'atelier', 'secteur']);
          }
          // --------------------------------

          const strOrderNum = cleanString(rawOrderNum);
          const strProductCode = cleanString(rawProductCode);

          // Parse number using robust parser
          const valProdQty = parseQuantity(rawProdQty);

          // --- 4. Grouping Logic (Fill-Down) ---
          let isNewOrder = false;

          if (!currentOrder) {
            isNewOrder = true;
          } else {
            const isOrderNumChanged = strOrderNum !== "" && strOrderNum !== currentOrder.workOrderNumber;
            const isProductCodeChanged = strProductCode !== "" && strProductCode !== currentOrder.productCode;

            if (isOrderNumChanged) {
              isNewOrder = true;
            } else if (strOrderNum === "" && isProductCodeChanged) {
              isNewOrder = true;
            }
          }

          if (isNewOrder) {
            const hasHeaderInfo = strOrderNum !== "" || strProductCode !== "";

            if (hasHeaderInfo) {
              currentOrder = {
                workOrderNumber: strOrderNum || (strProductCode ? `OF-${strProductCode}` : `CMD-${index + 1}`),
                productCode: strProductCode || 'N/A',
                targetQuantity: valProdQty,
                materials: [],
                launchDate: parseExcelDate(rawLaunchDate),
                uap: cleanString(rawUap)
              };
              orders.push(currentOrder);
            }
          } else if (currentOrder) {
            // Fill-down logic: update missing info if found on subsequent lines (merged cells)
            if (currentOrder.workOrderNumber.startsWith('CMD-') && strOrderNum) currentOrder.workOrderNumber = strOrderNum;
            if (currentOrder.productCode === 'N/A' && strProductCode) currentOrder.productCode = strProductCode;
            if (currentOrder.targetQuantity === 0 && valProdQty > 0) currentOrder.targetQuantity = valProdQty;

            // Update custom fields if found on sub-lines
            if (!currentOrder.launchDate && rawLaunchDate) currentOrder.launchDate = parseExcelDate(rawLaunchDate);
            if (!currentOrder.uap && rawUap) currentOrder.uap = cleanString(rawUap);
          }

          // --- 5. Extract Material Data ---
          if (currentOrder) {
            // Material Code Detection Strategies
            let rawMaterialCode = getValue(
              [
                'matierespremieresarticlereference',
                'matierespremieresreference',
                'codematiere',
                'refmatiere',
                'articlematiere',
                'composantcode',
                'codecomposant',
                'refcomposant',
                'composantref',
                'composantarticlereference',
                'composants',
                'composant'
              ],
              ['produire', 'ordre', 'nom', 'designation', 'quantite', 'reelle', 'of', 'description']
            );

            if (rawMaterialCode === undefined) {
              rawMaterialCode = getValue(
                ['reference', 'code', 'matiere', 'composant', 'article', 'produit'],
                ['produire', 'ordre', 'nom', 'designation', 'quantite', 'reelle', 'of', 'description', 'cable']
              );
            }

            let materialCode = cleanString(rawMaterialCode);

            if (!materialCode && !isNewOrder && currentOrder) {
              const rowProductVal = cleanString(rawProductCode);
              if (rowProductVal && rowProductVal !== currentOrder.productCode) {
                materialCode = rowProductVal;
              }
            }

            // Designation
            let rawDesignation = getValue(
              ['matierespremieresarticlenom', 'matierespremieresnom', 'designation', 'description', 'nommatiere', 'composantnom', 'nomcomposant'],
              ['reference', 'interne', 'quantite', 'reelle']
            );
            if (rawDesignation === undefined) {
              rawDesignation = getValue(
                ['nom'],
                ['reference', 'interne', 'quantite', 'reelle', 'ordre', 'client']
              );
            }

            // Quantity — use the "Qté" column value directly (it's already the total required quantity)
            const rawQuantity = getValue(
              ['matierespremieresquantitereelle', 'quantitereelle', 'qtymat', 'quantite', 'qte', 'composantquantite'],
              ['produire', 'prevue', 'aproduire', 'theorique', 'ordre', 'prod', 'of', 'demandee', 'designation', 'nom', 'description']
            );

            // Unit
            const rawUnit = getValue(
              ['um', 'unite'],
              ['numero', 'num', 'nom', 'reference', 'code', 'designation']
            );

            const rawLocation = getValue(['emplacement', 'loc', 'zone']);

            if (materialCode && materialCode.length > 0 && !ignoredSet.has(materialCode)) {
              const location = cleanString(rawLocation) || 'Z-00';

              let qty = parseQuantity(rawQuantity);
              let unit = cleanString(rawUnit) || 'pcs';

              if (qty === 0 && rawUnit) {
                const qtyFromUnit = parseQuantity(rawUnit);
                if (qtyFromUnit > 0) {
                  qty = qtyFromUnit;
                  const potentialUnit = String(rawUnit).replace(/[0-9.,\\s]/g, '');
                  if (potentialUnit.length > 0) {
                    unit = potentialUnit;
                  }
                }
              }

              const designation = cleanString(rawDesignation) || 'Matière Inconnue';

              const existing = currentOrder.materials.find(m => m.materialCode === materialCode && m.location === location);

              if (existing) {
                existing.quantity = Math.round((existing.quantity + qty) * 1000) / 1000;
              } else {
                currentOrder.materials.push({
                  materialCode: materialCode,
                  designation: designation,
                  quantity: qty,
                  unit: unit,
                  location: location
                });
              }
            }
          }
        });

        // Final Validation
        const validOrders = orders.filter(o => o.materials.length > 0);

        if (validOrders.length === 0) {
          const foundHeaders = rawRows.length > 0 ? Object.keys(rawRows[0]).join(', ') : 'Aucun';
          const msg = ignoredCodes.length > 0 ? " (Vérifiez aussi votre liste d'exclusions)" : "";
          throw new Error(`Aucune commande valide trouvée${msg}. \n\nVérifiez que le fichier contient bien des lignes de matières (Codes Composants).\n\nEn-têtes détectés: ${foundHeaders.substring(0, 150)}...`);
        }

        resolve({ orders: validOrders });
      } catch (error: any) {
        console.error("Erreur parsing Excel:", error);
        reject(new Error(error.message || "Erreur inconnue lors de l'analyse du fichier Excel"));
      }
    };

    reader.onerror = (error) => reject(error);
    reader.readAsArrayBuffer(file);
  });
};

// NEW: Function to parse Reception File
export const parseExcelReceptions = async (file: File): Promise<ReceptionData[]> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        if (!data) throw new Error("Erreur de lecture du fichier");

        const workbook = read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        // Auto-detect header row
        const aoa = utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
        let headerRowIndex = 0;
        for (let i = 0; i < Math.min(aoa.length, 10); i++) {
          const rowStr = aoa[i].map(cell => normalizeHeader(String(cell))).join(' ');
          // Looking for 'article' and 'colis' or 'quantite'
          if (rowStr.includes('article') && (rowStr.includes('colis') || rowStr.includes('quantite'))) {
            headerRowIndex = i;
            break;
          }
        }

        const rows = utils.sheet_to_json<any>(worksheet, { range: headerRowIndex, defval: "" });

        // Aggregation Map to handle duplicates (same article, multiple boxes)
        const receptionMap = new Map<string, ReceptionData>();

        rows.forEach((row) => {
          const keys = Object.keys(row);
          const getValue = (target: string[]) => {
            const key = keys.find(k => target.some(t => normalizeHeader(k).includes(t)));
            return key ? row[key] : undefined;
          };

          const rawCode = getValue(['article', 'reference', 'code']);
          const rawQty = getValue(['quantite', 'qte']);
          const rawColis = getValue(['colis', 'paquet', 'box']);

          const materialCode = cleanString(rawCode);
          const receivedQty = parseQuantity(rawQty);
          const packageNum = cleanString(rawColis);

          if (materialCode) {
            if (receptionMap.has(materialCode)) {
              // Aggregate existant
              const existing = receptionMap.get(materialCode)!;
              existing.receivedQty = Math.round((existing.receivedQty + receivedQty) * 1000) / 1000;

              // Concatenate package number if different
              if (packageNum && !existing.packageNum.includes(packageNum)) {
                existing.packageNum = existing.packageNum
                  ? `${existing.packageNum}, ${packageNum}`
                  : packageNum;
              }
            } else {
              // Create new entry
              receptionMap.set(materialCode, {
                materialCode,
                receivedQty,
                packageNum
              });
            }
          }
        });

        const receptions = Array.from(receptionMap.values());

        if (receptions.length === 0) {
          throw new Error("Aucune ligne de réception valide trouvée. Vérifiez les colonnes 'Article', 'Quantité', 'Colis'.");
        }

        resolve(receptions);

      } catch (err: any) {
        console.error("Erreur parsing Reception:", err);
        reject(err);
      }
    };
    reader.onerror = (error) => reject(error);
    reader.readAsArrayBuffer(file);
  });
};

// Local performance analysis logic replacement for Gemini
export const analyzePerformanceWithGemini = async (stats: any): Promise<string> => {
  const score = stats.globalScore;
  const tmlDiff = stats.tmlActual - stats.tmlTarget;

  if (score >= 90) {
    return "Performance exceptionnelle ! Maintenez ce niveau de précision et de rapidité.";
  } else if (score >= 75) {
    return "Bon travail. Concentrez-vous sur la régularité pour atteindre les objectifs cibles.";
  } else if (tmlDiff > 0.5) {
    return "Attention au TML : essayez d'optimiser vos trajets de picking pour gagner en fluidité.";
  } else if (stats.precision < 95) {
    return "La précision est la clé. Prenez le temps de bien vérifier chaque article.";
  } else {
    return "Continuez vos efforts. La régularité et la rigueur feront monter votre score global.";
  }
};
