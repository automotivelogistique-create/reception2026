-- Vérification des données module préparation
SELECT 'Users' as table_name, count(*) FROM "Users"
UNION ALL SELECT 'ManufacturingOrders', count(*) FROM "ManufacturingOrders"
UNION ALL SELECT 'Materials', count(*) FROM "Materials"
UNION ALL SELECT 'Messages', count(*) FROM "Messages"
UNION ALL SELECT 'AppConfig', count(*) FROM "AppConfig";

SELECT id, username, role, "fullName" FROM "Users";
SELECT id, "workOrderNumber", "productCode", status, "assignedToUserId" FROM "ManufacturingOrders";
SELECT id, "materialCode", designation, quantity, "pickedQuantity", "orderId" FROM "Materials";
