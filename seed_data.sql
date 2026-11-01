-- Script de seed pour remplir la base de données avec des données de test
-- À exécuter : docker exec -i logistique-reception-db psql -U logistique -d logistique_db < seed_data.sql

-- ============================================================
-- 1. SYSTEME CONFIG (value est jsonb, id a besoin de gen_random_uuid())
-- ============================================================
INSERT INTO system_config (id, key, value, updated_at) VALUES
(gen_random_uuid(), 'reception_prefix', '"BR"', NOW()),
(gen_random_uuid(), 'reception_counter', '"100"', NOW()),
(gen_random_uuid(), 'delivery_prefix', '"BL"', NOW()),
(gen_random_uuid(), 'delivery_counter', '"50"', NOW()),
(gen_random_uuid(), 'kpi_visibility', '{"progression": true, "anomalies": true, "speed": true, "efficiency": true}', NOW())
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();

-- ============================================================
-- 2. ROLE RIGHTS (id a besoin de gen_random_uuid(), roles est jsonb)
-- ============================================================
INSERT INTO role_rights (id, feature_id, feature_name, roles, updated_at) VALUES
(gen_random_uuid(), 'create_session', 'Créer une session', '{"Administrateur": true, "Superviseur": true, "Magasinier": true, "Portail": false}', NOW()),
(gen_random_uuid(), 'import_invoice', 'Importer des factures', '{"Administrateur": true, "Superviseur": true, "Magasinier": true, "Portail": false}', NOW()),
(gen_random_uuid(), 'scan_articles', 'Scanner des articles', '{"Administrateur": true, "Superviseur": true, "Magasinier": true, "Portail": false}', NOW()),
(gen_random_uuid(), 'modify_quantities', 'Modifier quantités', '{"Administrateur": true, "Superviseur": true, "Magasinier": true, "Portail": false}', NOW()),
(gen_random_uuid(), 'change_session_status', 'Changer statut session', '{"Administrateur": true, "Superviseur": true, "Magasinier": true, "Portail": false}', NOW()),
(gen_random_uuid(), 'block_session', 'Bloquer session', '{"Administrateur": true, "Superviseur": true, "Magasinier": false, "Portail": false}', NOW()),
(gen_random_uuid(), 'delete_session', 'Supprimer session', '{"Administrateur": true, "Superviseur": true, "Magasinier": false, "Portail": false}', NOW()),
(gen_random_uuid(), 'manage_articles', 'Gérer articles', '{"Administrateur": true, "Superviseur": true, "Magasinier": false, "Portail": false}', NOW()),
(gen_random_uuid(), 'manage_clients', 'Gérer clients', '{"Administrateur": true, "Superviseur": true, "Magasinier": false, "Portail": false}', NOW()),
(gen_random_uuid(), 'manage_suppliers', 'Gérer fournisseurs', '{"Administrateur": true, "Superviseur": true, "Magasinier": false, "Portail": false}', NOW()),
(gen_random_uuid(), 'view_dashboard', 'Voir dashboard', '{"Administrateur": true, "Superviseur": true, "Magasinier": true, "Portail": false}', NOW()),
(gen_random_uuid(), 'generate_report', 'Générer rapport', '{"Administrateur": true, "Superviseur": true, "Magasinier": true, "Portail": false}', NOW()),
(gen_random_uuid(), 'system_config', 'Configuration système', '{"Administrateur": true, "Superviseur": false, "Magasinier": false, "Portail": false}', NOW()),
(gen_random_uuid(), 'manage_users', 'Gérer utilisateurs', '{"Administrateur": true, "Superviseur": false, "Magasinier": false, "Portail": false}', NOW()),
(gen_random_uuid(), 'access_settings', 'Accès paramètres', '{"Administrateur": true, "Superviseur": false, "Magasinier": false, "Portail": false}', NOW())
ON CONFLICT (feature_id) DO NOTHING;

-- ============================================================
-- 3. CLIENTS
-- ============================================================
INSERT INTO clients (id, code, name, contact, address, email, phone, created_at) VALUES
(gen_random_uuid(), 'CLI-001', 'SARL DistribNord', 'M. Dupont', '12 Rue de la Paix, 75002 Paris', 'contact@distribnord.fr', '0142567890', NOW()),
(gen_random_uuid(), 'CLI-002', 'SARL LogiSud', 'Mme Martin', '45 Avenue de la République, 13001 Marseille', 'martin@logisud.fr', '0491234567', NOW()),
(gen_random_uuid(), 'CLI-003', 'EURL TransportEst', 'M. Leroy', '8 Rue des Vosges, 67000 Strasbourg', 'leroy@transportest.fr', '0388123456', NOW()),
(gen_random_uuid(), 'CLI-004', 'SAS OuestImport', 'Mme Petit', '22 Quai des Chartrons, 33000 Bordeaux', 'petit@ouestimport.fr', '0556789012', NOW()),
(gen_random_uuid(), 'CLI-005', 'SARL SudExport', 'M. Roux', '15 Promenade des Anglais, 06000 Nice', 'roux@sudexport.fr', '0493123456', NOW())
ON CONFLICT (code) DO NOTHING;

-- ============================================================
-- 4. FOURNISSEURS
-- ============================================================
INSERT INTO suppliers (id, code, name, contact, address, email, phone, created_at) VALUES
(gen_random_uuid(), 'FOU-001', 'AgroFrais SAS', 'M. Bernard', 'Zone Industrielle Nord, 69003 Lyon', 'contact@agrofrais.fr', '0478123456', NOW()),
(gen_random_uuid(), 'FOU-002', 'Vins & Co', 'Mme Dubois', 'Route des Vins, 21200 Beaune', 'dubois@vinsetco.fr', '0380123456', NOW()),
(gen_random_uuid(), 'FOU-003', 'Fromageries du Mont', 'M. Petit', 'Rue des Fromageries, 25000 Besançon', 'petit@fromageries-mont.fr', '0381123456', NOW()),
(gen_random_uuid(), 'FOU-004', 'Poissonnerie Centrale', 'Mme Laurent', 'Marché Central, 13002 Marseille', 'laurent@poissonnerie.fr', '0491123456', NOW()),
(gen_random_uuid(), 'FOU-005', 'Boulangerie Artisanale', 'M. Moreau', 'Rue du Four, 67000 Strasbourg', 'moreau@boulangerie-art.fr', '0388123456', NOW())
ON CONFLICT (code) DO NOTHING;

-- ============================================================
-- 5. ARTICLES
-- ============================================================
INSERT INTO articles (id, code, designation, unit, weight, created_at) VALUES
(gen_random_uuid(), 'ART-001', 'Café en grains 1kg', 'kg', 1.000, NOW()),
(gen_random_uuid(), 'ART-002', 'Thé vert boîte 100g', 'pcs', 0.100, NOW()),
(gen_random_uuid(), 'ART-003', 'Sucre roux 5kg', 'kg', 5.000, NOW()),
(gen_random_uuid(), 'ART-004', 'Farine T55 1kg', 'kg', 1.000, NOW()),
(gen_random_uuid(), 'ART-005', 'Huile d''olive 1L', 'bouteille', 0.920, NOW()),
(gen_random_uuid(), 'ART-006', 'Pâtes 500g', 'pcs', 0.500, NOW()),
(gen_random_uuid(), 'ART-007', 'Riz basmati 1kg', 'kg', 1.000, NOW()),
(gen_random_uuid(), 'ART-008', 'Conserve de tomates 400g', 'boîte', 0.400, NOW()),
(gen_random_uuid(), 'ART-009', 'Moutarde 200g', 'pot', 0.200, NOW()),
(gen_random_uuid(), 'ART-010', 'Sel de mer 1kg', 'kg', 1.000, NOW())
ON CONFLICT (code) DO NOTHING;

-- ============================================================
-- 6. SESSIONS (enums autorises : DRAFT, VERIFIED, COMPLETED, BLOCKED)
-- ============================================================
DO $$
DECLARE
    v_client_id uuid;
    v_supplier_id uuid;
    v_user_id uuid;
    v_session_id uuid;
BEGIN
    -- Récupérer un client et un fournisseur existants
    SELECT id INTO v_client_id FROM clients ORDER BY created_at LIMIT 1;
    SELECT id INTO v_supplier_id FROM suppliers ORDER BY created_at LIMIT 1;
    SELECT id INTO v_user_id FROM users WHERE username = 'Admin' ORDER BY created_at LIMIT 1;

    -- Session 1 : Réception terminée
    INSERT INTO sessions (id, type, reference, third_party_id, third_party_name, third_party_type, status, palette_count, created_by, created_at, updated_at)
    VALUES (gen_random_uuid(), 'RECEPTION', 'REC-2024-001', v_client_id, 'SARL DistribNord', 'client', 'COMPLETED', 12, v_user_id, NOW() - interval '5 days', NOW() - interval '5 days')
    RETURNING id INTO v_session_id;

    INSERT INTO invoice_items (id, session_id, order_number, code, designation, expected_qty, unit_price, location, colis, created_at)
    VALUES
    (gen_random_uuid(), v_session_id, 'CMD-001', 'ART-001', 'Café en grains 1kg', 100, 15.50, 'A-01', 'C-001', NOW() - interval '5 days'),
    (gen_random_uuid(), v_session_id, 'CMD-001', 'ART-003', 'Sucre roux 5kg', 50, 8.20, 'A-02', 'C-002', NOW() - interval '5 days'),
    (gen_random_uuid(), v_session_id, 'CMD-001', 'ART-005', 'Huile d''olive 1L', 30, 12.00, 'B-01', 'C-003', NOW() - interval '5 days');

    -- Session 2 : Réception vérifiée (en lieu et place de IN_PROGRESS qui n'existe pas)
    INSERT INTO sessions (id, type, reference, third_party_id, third_party_name, third_party_type, status, palette_count, created_by, created_at, updated_at)
    VALUES (gen_random_uuid(), 'RECEPTION', 'REC-2024-002', v_supplier_id, 'AgroFrais SAS', 'supplier', 'VERIFIED', 8, v_user_id, NOW() - interval '2 days', NOW() - interval '2 days')
    RETURNING id INTO v_session_id;

    INSERT INTO invoice_items (id, session_id, order_number, code, designation, expected_qty, unit_price, location, colis, created_at)
    VALUES
    (gen_random_uuid(), v_session_id, 'CMD-002', 'ART-002', 'Thé vert boîte 100g', 200, 4.50, 'C-01', 'C-004', NOW() - interval '2 days'),
    (gen_random_uuid(), v_session_id, 'CMD-002', 'ART-004', 'Farine T55 1kg', 100, 2.80, 'C-02', 'C-005', NOW() - interval '2 days'),
    (gen_random_uuid(), v_session_id, 'CMD-002', 'ART-006', 'Pâtes 500g', 150, 1.20, 'C-03', 'C-006', NOW() - interval '2 days'),
    (gen_random_uuid(), v_session_id, 'CMD-002', 'ART-007', 'Riz basmati 1kg', 80, 3.50, 'C-04', 'C-007', NOW() - interval '2 days');

    -- Session 3 : Brouillon
    INSERT INTO sessions (id, type, reference, third_party_id, third_party_name, third_party_type, status, palette_count, created_by, created_at, updated_at)
    VALUES (gen_random_uuid(), 'RECEPTION', 'REC-2024-003', v_client_id, 'EURL TransportEst', 'client', 'DRAFT', 0, v_user_id, NOW() - interval '1 day', NOW() - interval '1 day');

    -- Session 4 : Livraison bloquée
    INSERT INTO sessions (id, type, reference, third_party_id, third_party_name, third_party_type, status, palette_count, created_by, created_at, updated_at)
    VALUES (gen_random_uuid(), 'DELIVERY', 'LIV-2024-001', v_supplier_id, 'Vins & Co', 'supplier', 'BLOCKED', 5, v_user_id, NOW() - interval '3 days', NOW() - interval '3 days');

    -- Session 5 : Réception vérifiée
    INSERT INTO sessions (id, type, reference, third_party_id, third_party_name, third_party_type, status, palette_count, created_by, created_at, updated_at)
    VALUES (gen_random_uuid(), 'RECEPTION', 'REC-2024-004', v_client_id, 'SARL SudExport', 'client', 'VERIFIED', 15, v_user_id, NOW() - interval '1 day', NOW() - interval '1 day')
    RETURNING id INTO v_session_id;

    INSERT INTO invoice_items (id, session_id, order_number, code, designation, expected_qty, unit_price, location, colis, created_at)
    VALUES
    (gen_random_uuid(), v_session_id, 'CMD-003', 'ART-008', 'Conserve de tomates 400g', 500, 1.80, 'D-01', 'C-008', NOW() - interval '1 day'),
    (gen_random_uuid(), v_session_id, 'CMD-003', 'ART-009', 'Moutarde 200g', 100, 2.50, 'D-02', 'C-009', NOW() - interval '1 day'),
    (gen_random_uuid(), v_session_id, 'CMD-003', 'ART-010', 'Sel de mer 1kg', 200, 0.90, 'D-03', 'C-010', NOW() - interval '1 day');
END $$;

-- ============================================================
-- RÉCAPITULATIF
-- ============================================================
SELECT 'clients' as table_name, count(*) FROM clients
UNION ALL SELECT 'suppliers', count(*) FROM suppliers
UNION ALL SELECT 'articles', count(*) FROM articles
UNION ALL SELECT 'sessions', count(*) FROM sessions
UNION ALL SELECT 'invoice_items', count(*) FROM invoice_items
UNION ALL SELECT 'users', count(*) FROM users;
