-- Vérification des données après restauration du backup 20261029_231428
SELECT 'users' as table_name, count(*) FROM "Users"
UNION ALL SELECT 'sessions', count(*) FROM sessions
UNION ALL SELECT 'clients', count(*) FROM clients
UNION ALL SELECT 'suppliers', count(*) FROM suppliers
UNION ALL SELECT 'articles', count(*) FROM articles
UNION ALL SELECT 'invoice_items', count(*) FROM invoice_items;

SELECT 'ManufacturingOrders' as table_name, count(*) FROM "ManufacturingOrders"
UNION ALL SELECT 'Materials', count(*) FROM "Materials"
UNION ALL SELECT 'Messages', count(*) FROM "Messages"
UNION ALL SELECT 'AppConfig', count(*) FROM "AppConfig";

-- Aperçu des données principales
SELECT id, username, role FROM "Users" LIMIT 10;
SELECT reference, third_party_name, status, palette_count FROM sessions LIMIT 10;
SELECT code, name FROM clients LIMIT 10;
SELECT code, name FROM suppliers LIMIT 10;
SELECT code, designation FROM articles LIMIT 10;
SELECT id, "workOrderNumber", "productCode", status FROM "ManufacturingOrders" LIMIT 10;
