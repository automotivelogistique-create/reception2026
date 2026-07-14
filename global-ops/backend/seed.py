from datetime import date, datetime, timedelta
from auth_jwt import get_password_hash


def seed_all(db):
    from models import User, Article, ProductionLine, Order, BacklogItem, PlanningItem, Client, Supplier, ArticleMovement

    # Users
    if not db.query(User).filter(User.username == "Admin").first():
        db.add(User(username="Admin", password_hash=get_password_hash("admin"), role="Administrateur"))
    if not db.query(User).filter(User.username == "Superviseur").first():
        db.add(User(username="Superviseur", password_hash=get_password_hash("1234"), role="Superviseur"))
    if not db.query(User).filter(User.username == "Magasinier").first():
        db.add(User(username="Magasinier", password_hash=get_password_hash("1234"), role="Magasinier"))
    db.commit()

    # Articles
    articles_data = [
        {"code": "MCH-9920-X", "designation": "Mâchoire de frein hydraulique", "category": "Mécanique", "unit": "pièce", "weight": 1.2, "stock_level": 150, "safety_stock": 30, "supplier_name": "Aciers Réunis", "location": "A1-03"},
        {"code": "RAW-STEEL-01", "designation": "Acier laminé à chaud 10mm", "category": "Matière première", "unit": "kg", "weight": 0, "stock_level": 5000, "safety_stock": 2000, "supplier_name": "Aciers Réunis", "location": "B2-01"},
        {"code": "OLD-CON-V4", "designation": "Connecteur V4 obsolete", "category": "Électrique", "unit": "pièce", "weight": 0.05, "stock_level": 47, "safety_stock": 100, "status": "OBSOLETE", "supplier_name": "ElecPro", "location": "C3-12"},
        {"code": "MCH-4411-B", "designation": "Roulement à billes double rangée", "category": "Mécanique", "unit": "pièce", "weight": 0.8, "stock_level": 320, "safety_stock": 50, "supplier_name": "Transmission SA", "location": "A1-08"},
        {"code": "RAW-ALU-09", "designation": "Aluminium 6061-T6 barre 3m", "category": "Matière première", "unit": "kg", "weight": 0, "stock_level": 1200, "safety_stock": 500, "supplier_name": "Métaux France", "location": "B2-05"},
        {"code": "AR-90234-XL", "designation": "Agrafes renforcées XL", "category": "Quincaillerie", "unit": "boîte", "weight": 0.3, "stock_level": 89, "safety_stock": 40, "supplier_name": "Fixation Pro", "location": "D1-02"},
        {"code": "PX-112-BLUE", "designation": "Panneau signalétique bleu 300x200", "category": "Signalétique", "unit": "pièce", "weight": 0.15, "stock_level": 210, "safety_stock": 60, "supplier_name": "SignaPrint", "location": "D2-07"},
        {"code": "VK-5582-F", "designation": "Vanne à boisseau DN50", "category": "Plomberie", "unit": "pièce", "weight": 2.1, "stock_level": 65, "safety_stock": 20, "supplier_name": "FluidControl", "location": "E1-04"},
        {"code": "CH-441-Z", "designation": "Charnière inox ZAMAC", "category": "Quincaillerie", "unit": "pièce", "weight": 0.12, "stock_level": 440, "safety_stock": 100, "supplier_name": "Quincaillerie Générale", "location": "D1-09"},
        {"code": "GB-8821-X", "designation": "Goujon fileté M16 x 200", "category": "Quincaillerie", "unit": "pièce", "weight": 0.25, "stock_level": 780, "safety_stock": 200, "supplier_name": "Boulonnerie Centrale", "location": "D1-01"},
    ]
    for a in articles_data:
        if not db.query(Article).filter(Article.code == a["code"]).first():
            db.add(Article(**a))
    db.commit()

    # Production Lines
    lines_data = [
        {"code": "LIG-A", "name": "Ligne A - Assemblage", "supervisor": "Jean Dupont", "target_units": 500, "completed_units": 320, "status": "EN COURS"},
        {"code": "LIG-B", "name": "Ligne B - Finition", "supervisor": "Marie Lambert", "target_units": 400, "completed_units": 280, "status": "EN COURS"},
        {"code": "LIG-C", "name": "Ligne C - Packaging", "supervisor": "Ahmed Khelil", "target_units": 600, "completed_units": 410, "status": "EN COURS"},
    ]
    for l in lines_data:
        if not db.query(ProductionLine).filter(ProductionLine.code == l["code"]).first():
            db.add(ProductionLine(**l))
    db.commit()

    # Orders
    orders_data = [
        {"reference": "CMD-2024-001", "article_code": "MCH-9920-X", "designation": "Mâchoire de frein hydraulique", "quantity": 50, "delivery_date": date(2024, 12, 15), "status": "In Production"},
        {"reference": "CMD-2024-002", "article_code": "AR-90234-XL", "designation": "Agrafes renforcées XL", "quantity": 200, "delivery_date": date(2024, 12, 10), "status": "Completed"},
        {"reference": "CMD-2024-003", "article_code": "VK-5582-F", "designation": "Vanne à boisseau DN50", "quantity": 30, "delivery_date": date(2024, 11, 30), "status": "Delayed"},
        {"reference": "CMD-2024-004", "article_code": "RAW-STEEL-01", "designation": "Acier laminé à chaud 10mm", "quantity": 1000, "delivery_date": date(2025, 1, 20), "status": "In Production"},
        {"reference": "CMD-2024-005", "article_code": "PX-112-BLUE", "designation": "Panneau signalétique bleu 300x200", "quantity": 75, "delivery_date": date(2024, 12, 20), "status": "In Production"},
    ]
    for o in orders_data:
        if not db.query(Order).filter(Order.reference == o["reference"]).first():
            db.add(Order(**o))
    db.commit()

    # Backlog Items
    backlog_data = [
        {"article_code": "MCH-9920-X", "designation": "Mâchoire de frein hydraulique", "category": "Mécanique", "ordered_qty": 500, "planned_qty": 320, "remaining_qty": 180, "status": "Critical Delay", "lead_supplier": "Aciers Réunis", "priority": "Critical"},
        {"article_code": "RAW-STEEL-01", "designation": "Acier laminé à chaud 10mm", "category": "Matière première", "ordered_qty": 2000, "planned_qty": 1500, "remaining_qty": 500, "status": "In Production", "lead_supplier": "Aciers Réunis", "priority": "High"},
        {"article_code": "MCH-4411-B", "designation": "Roulement à billes double rangée", "category": "Mécanique", "ordered_qty": 300, "planned_qty": 300, "remaining_qty": 0, "status": "Completed", "lead_supplier": "Transmission SA", "priority": "Normal"},
        {"article_code": "RAW-ALU-09", "designation": "Aluminium 6061-T6 barre 3m", "category": "Matière première", "ordered_qty": 800, "planned_qty": 600, "remaining_qty": 200, "status": "In Production", "lead_supplier": "Métaux France", "priority": "High"},
        {"article_code": "GB-8821-X", "designation": "Goujon fileté M16 x 200", "category": "Quincaillerie", "ordered_qty": 1500, "planned_qty": 800, "remaining_qty": 700, "status": "Critical Delay", "lead_supplier": "Boulonnerie Centrale", "priority": "Critical"},
    ]
    for b in backlog_data:
        if not db.query(BacklogItem).filter(BacklogItem.article_code == b["article_code"]).first():
            db.add(BacklogItem(**b))
    db.commit()

    # Planning Items
    today = datetime.utcnow()
    iso = today.isocalendar()
    planning_data = [
        {"sku": "MCH-9920-X", "designation": "Mâchoire de frein hydraulique", "target_qty": 500, "planned_qty": 480, "variance": -20, "status": "In Production", "week_number": iso[1], "year": iso[0]},
        {"sku": "AR-90234-XL", "designation": "Agrafes renforcées XL", "target_qty": 300, "planned_qty": 300, "variance": 0, "status": "Completed", "week_number": iso[1], "year": iso[0]},
        {"sku": "PX-112-BLUE", "designation": "Panneau signalétique bleu 300x200", "target_qty": 200, "planned_qty": 150, "variance": -50, "status": "In Production", "week_number": iso[1], "year": iso[0]},
        {"sku": "VK-5582-F", "designation": "Vanne à boisseau DN50", "target_qty": 100, "planned_qty": 60, "variance": -40, "status": "Delayed", "week_number": iso[1], "year": iso[0]},
        {"sku": "GB-8821-X", "designation": "Goujon fileté M16 x 200", "target_qty": 1000, "planned_qty": 1000, "variance": 0, "status": "Completed", "week_number": iso[1], "year": iso[0]},
    ]
    for p in planning_data:
        if not db.query(PlanningItem).filter(PlanningItem.sku == p["sku"], PlanningItem.week_number == p["week_number"]).first():
            db.add(PlanningItem(**p))
    db.commit()

    # Clients
    clients_data = [
        {"code": "CLT-001", "name": "Transport Logistique SAS", "contact": "Pierre Durand", "email": "pierre@tlsas.fr", "phone": "01-23-45-67-89", "address": "12 Rue de la Logistique, 75012 Paris"},
        {"code": "CLT-002", "name": "Industries Métalliques du Sud", "contact": "Fatima Benali", "email": "f.benali@imsud.fr", "phone": "04-91-23-45-67", "address": "ZI Marseille-Est, 13011 Marseille"},
    ]
    for c in clients_data:
        if not db.query(Client).filter(Client.code == c["code"]).first():
            db.add(Client(**c))
    db.commit()

    # Suppliers
    suppliers_data = [
        {"code": "SUP-001", "name": "Aciers Réunis", "contact": "Marc Lefèvre", "email": "m.lefevre@aciers-reunis.fr", "phone": "03-20-11-22-33", "address": "45 Rue de la Métallurgie, 59000 Lille"},
        {"code": "SUP-002", "name": "Boulonnerie Centrale", "contact": "Sophie Moreau", "email": "s.moreau@boulonnerie-centrale.fr", "phone": "02-40-44-55-66", "address": "8 Rue des Vis,BTP, 44000 Nantes"},
    ]
    for s in suppliers_data:
        if not db.query(Supplier).filter(Supplier.code == s["code"]).first():
            db.add(Supplier(**s))
    db.commit()

    # Article Movements
    article_movements_data = [
        {"article_id": 1, "type": "IN", "quantity": 50, "reference": "Réappro Aciers Réunis", "moved_at": date.today() - timedelta(days=5)},
        {"article_id": 1, "type": "OUT", "quantity": 20, "reference": "CMD-2024-001", "moved_at": date.today() - timedelta(days=2)},
        {"article_id": 1, "type": "OUT", "quantity": 15, "reference": "CMD-2024-001", "moved_at": date.today() - timedelta(days=1)},
    ]
    existing_movements = db.query(ArticleMovement).count()
    if existing_movements == 0:
        for m in article_movements_data:
            db.add(ArticleMovement(**m))
    db.commit()
