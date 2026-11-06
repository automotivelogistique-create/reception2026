    const sortedMaterials = useMemo(() => {
        return [...(order.materials || [])]
            .filter(m => m.designation.toLowerCase().includes(searchTerm.toLowerCase()) || m.materialCode.toLowerCase().includes(searchTerm.toLowerCase()) || m.location.toLowerCase().includes(searchTerm.toLowerCase()))
            .sort((a, b) => {
                // 1. Tri principal : Location (natural sort alphanumérique)
                const re = /(\d+)|(\D+)/g;
                const pa = a.location.match(re) || [];
                const pb = b.location.match(re) || [];
                const n = Math.min(pa.length, pb.length);
                for (let i = 0; i < n; i++) {
                    const ai = parseInt(pa[i], 10), bi = parseInt(pb[i], 10);
                    if (!isNaN(ai) && !isNaN(bi)) { if (ai !== bi) return ai - bi; }
                    else { const c = pa[i].localeCompare(pb[i]); if (c !== 0) return c; }
                }
                const locCompare = pa.length - pb.length;
                if (locCompare !== 0) return locCompare;

                // 2. Tri secondaire : MaterialCode (alphabétique)
                const codeCompare = a.materialCode.localeCompare(b.materialCode);
                if (codeCompare !== 0) return codeCompare;

                // 3. Tri tertiaire : ID (stable, unique, déterministe)
                return a.id.localeCompare(b.id);
            });
    }, [order.materials, searchTerm]);
