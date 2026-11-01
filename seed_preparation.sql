-- Seed pour le module Préparation (OptiPick)
-- Tables : Users, ManufacturingOrders, Materials, Messages, AppConfig

-- 1. Users
INSERT INTO "Users" (id, username, password, role, "fullName", preferences) VALUES
('user-001', 'admin', '147852', 'admin', 'Administrateur', '{"theme": "dark", "notifications": true}'),
('user-002', 'magasinier', '1234', 'warehouse', 'Magasinier Principal', '{"theme": "light", "notifications": false}'),
('user-003', 'superviseur', '1234', 'supervisor', 'Superviseur Production', '{"theme": "dark", "notifications": true}')
ON CONFLICT (id) DO UPDATE SET username = EXCLUDED.username;

-- 2. ManufacturingOrders
INSERT INTO "ManufacturingOrders" (id, "workOrderNumber", "productCode", "targetQuantity", status, "createdAt", "estimatedTimeMinutes", "timerJson", "isBlocked", "assignedToUserId", priority, "launchDate", uap) VALUES
('order-001', 'OF-2024-001', 'PROD-A100', 500, 'IN_PROGRESS', NOW() - interval '2 days', 120, '{"seconds": 3600, "status": "running", "lastStartTime": null}', false, 'user-002', 'high', '2024-11-01', 'LIGNE-A'),
('order-002', 'OF-2024-002', 'PROD-B200', 300, 'PENDING', NOW() - interval '1 day', 90, '{"seconds": 0, "status": "idle", "lastStartTime": null}', false, NULL, 'medium', '2024-11-01', 'LIGNE-B'),
('order-003', 'OF-2024-003', 'PROD-C300', 800, 'FINISHED', NOW() - interval '3 days', 240, '{"seconds": 7200, "status": "finished", "lastStartTime": null}', false, 'user-002', 'low', '2024-10-29', 'LIGNE-A'),
('order-004', 'OF-2024-004', 'PROD-D400', 200, 'PAUSED', NOW() - interval '1 day', 60, '{"seconds": 1800, "status": "paused", "lastStartTime": null}', true, 'user-002', 'high', '2024-11-01', 'LIGNE-C'),
('order-005', 'OF-2024-005', 'PROD-E500', 400, 'DRAFT', NOW() - interval '4 hours', 150, '{"seconds": 0, "status": "idle", "lastStartTime": null}', false, NULL, 'medium', '2024-11-01', 'LIGNE-D')
ON CONFLICT (id) DO UPDATE SET "workOrderNumber" = EXCLUDED."workOrderNumber";

-- 3. Materials
INSERT INTO "Materials" (id, "orderId", "materialCode", designation, quantity, "pickedQuantity", unit, location, "historyJson", "replenishedQuantity", "replenishmentHistoryJson", "abandonedQuantity", "abandonmentHistoryJson", "shortageStatus", "isShortageResolved", "receivedQuantity", "packageNumber", "isValidated") VALUES
('mat-001', 'order-001', 'MAT-001', 'Acier inoxydable 304', 100, 75, 'kg', 'ZONE-A1', '[]', 0, '[]', 0, '[]', 'pending', false, 0, 'PKG-001', true),
('mat-002', 'order-001', 'MAT-002', 'Boulons M12x50', 200, 150, 'pcs', 'ZONE-B2', '[]', 10, '[{"timestamp": "2024-10-31T10:00:00", "previousQuantity": 0, "newQuantity": 10}]', 0, '[]', 'resolved', true, 10, 'PKG-002', true),
('mat-003', 'order-001', 'MAT-003', 'Roulements à billes', 500, 300, 'pcs', 'ZONE-C3', '[]', 0, '[]', 50, '[{"timestamp": "2024-11-01T08:00:00", "reason": "défaut qualité"}]', 'shortage', false, 450, 'PKG-003', false),
('mat-004', 'order-002', 'MAT-004', 'Tuyaux PVC 50mm', 150, 150, 'm', 'ZONE-D4', '[]', 0, '[]', 0, '[]', 'pending', false, 150, 'PKG-004', true),
('mat-005', 'order-002', 'MAT-005', 'Raccords PVC', 80, 60, 'pcs', 'ZONE-D5', '[]', 20, '[{"timestamp": "2024-10-31T14:00:00", "previousQuantity": 0, "newQuantity": 20}]', 0, '[]', 'pending', false, 80, 'PKG-005', true),
('mat-006', 'order-003', 'MAT-006', 'Plaques aluminium', 400, 400, 'kg', 'ZONE-E6', '[]', 0, '[]', 0, '[]', 'pending', false, 400, 'PKG-006', true),
('mat-007', 'order-004', 'MAT-007', 'Câbles électriques', 100, 40, 'm', 'ZONE-F7', '[]', 0, '[]', 0, '[]', 'shortage', false, 100, 'PKG-007', false),
('mat-008', 'order-005', 'MAT-008', 'Vis à bois 4x40', 300, 0, 'pcs', 'ZONE-G8', '[]', 0, '[]', 0, '[]', 'pending', false, 300, 'PKG-008', false),
('mat-009', 'order-005', 'MAT-009', 'Colle bois 500ml', 60, 0, 'bouteille', 'ZONE-G9', '[]', 0, '[]', 0, '[]', 'pending', false, 60, 'PKG-009', false),
('mat-010', 'order-001', 'MAT-010', 'Vernis protecteur', 20, 15, 'litre', 'ZONE-H10', '[]', 0, '[]', 0, '[]', 'pending', false, 20, 'PKG-010', true)
ON CONFLICT (id) DO UPDATE SET designation = EXCLUDED.designation;

-- 4. Messages
INSERT INTO "Messages" (id, "senderId", "receiverId", content, type, timestamp, "isRead") VALUES
('msg-001', 'user-001', 'user-002', 'Bonjour, pouvez-vous vérifier la commande OF-2024-001 ?', 'text', NOW() - interval '1 hour', false),
('msg-002', 'user-002', 'user-001', 'Oui, je suis sur la commande OF-2024-001, avancement à 75%.', 'text', NOW() - interval '55 minutes', true),
('msg-003', 'user-001', 'user-003', 'Alerte pénurie sur MAT-003 pour OF-2024-001.', 'text', NOW() - interval '2 hours', false),
('msg-003', 'user-003', 'user-001', 'Commande de MAT-003 passée, livraison demain.', 'text', NOW() - interval '1 hour', true)
ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content;

-- 5. AppConfig (settings, permissions, ignored_materials)
INSERT INTO "AppConfig" ("ConfigKey", "ConfigValue") VALUES
('settings', '{"timePerLine": 2, "enableLaunchDate": true, "launchDateLabel": "Date Lancement", "enableUap": true, "uapLabel": "UAP", "uapList": ["LIGNE-A", "LIGNE-B", "LIGNE-C", "LIGNE-D"], "showScoreGlobal": true, "showRapidity": true, "showPrecision": true, "showAttendance": true, "showCadence": true}'),
('permissions', '{"admin": {"canAccessSettings": true, "canImport": true, "canEditOrderDetails": true, "canDeleteOrder": true, "canBlockOrder": true, "canDeliverOrder": true, "canResetPreparation": true, "canChangePriority": true, "canExportData": true}, "warehouse": {"canAccessSettings": false, "canImport": false, "canEditOrderDetails": true, "canDeleteOrder": false, "canBlockOrder": false, "canDeliverOrder": true, "canResetPreparation": false, "canChangePriority": false, "canExportData": false}, "supervisor": {"canAccessSettings": false, "canImport": true, "canEditOrderDetails": true, "canDeleteOrder": false, "canBlockOrder": true, "canDeliverOrder": true, "canResetPreparation": false, "canChangePriority": true, "canExportData": true}}'),
('ignored_materials', '["MAT-999", "MAT-000"]')
ON CONFLICT ("ConfigKey") DO UPDATE SET "ConfigValue" = EXCLUDED."ConfigValue";

-- Récapitulatif
SELECT 'Users' as table_name, count(*) FROM "Users"
UNION ALL SELECT 'ManufacturingOrders', count(*) FROM "ManufacturingOrders"
UNION ALL SELECT 'Materials', count(*) FROM "Materials"
UNION ALL SELECT 'Messages', count(*) FROM "Messages"
UNION ALL SELECT 'AppConfig', count(*) FROM "AppConfig";
