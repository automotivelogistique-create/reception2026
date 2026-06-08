from sqlalchemy import Column, Integer, String, Float, DateTime, Text, ForeignKey, Date
from sqlalchemy.orm import relationship
from database import Base
from datetime import datetime, date


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, autoincrement=True)
    username = Column(String(100), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(50), default="Magasinier")
    created_at = Column(DateTime, default=datetime.utcnow)


class Article(Base):
    __tablename__ = "articles"
    id = Column(Integer, primary_key=True, autoincrement=True)
    code = Column(String(100), unique=True, nullable=False)
    designation = Column(String(300), nullable=True)
    category = Column(String(100), default="General")
    unit = Column(String(20), default="unite")
    weight = Column(Float, default=0)
    stock_level = Column(Integer, default=0)
    safety_stock = Column(Integer, default=0)
    status = Column(String(20), default="ACTIVE")
    supplier_name = Column(String(200), nullable=True)
    location = Column(String(100), nullable=True)
    internal_code = Column(String(100), nullable=True)
    production_time_min = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class ArticleMovement(Base):
    __tablename__ = "article_movements"
    id = Column(Integer, primary_key=True, autoincrement=True)
    article_id = Column(Integer, ForeignKey("articles.id"))
    type = Column(String(10))
    quantity = Column(Integer)
    reference = Column(String(100), nullable=True)
    moved_at = Column(Date, default=date.today)


class Order(Base):
    __tablename__ = "orders"
    id = Column(Integer, primary_key=True, autoincrement=True)
    reference = Column(String(100), unique=True, nullable=False)
    article_code = Column(String(100))
    designation = Column(String(300), nullable=True)
    quantity = Column(Integer)
    delivery_date = Column(Date, nullable=True)
    status = Column(String(30), default="In Production")
    created_at = Column(DateTime, default=datetime.utcnow)


class ProductionLine(Base):
    __tablename__ = "production_lines"
    id = Column(Integer, primary_key=True, autoincrement=True)
    code = Column(String(50), unique=True, nullable=False)
    name = Column(String(200))
    supervisor = Column(String(100), nullable=True)
    target_units = Column(Integer, default=0)
    completed_units = Column(Integer, default=0)
    status = Column(String(30), default="EN COURS")
    created_at = Column(DateTime, default=datetime.utcnow)


class BacklogItem(Base):
    __tablename__ = "backlog_items"
    id = Column(Integer, primary_key=True, autoincrement=True)
    article_code = Column(String(100))
    designation = Column(String(300), nullable=True)
    category = Column(String(100), nullable=True)
    ordered_qty = Column(Integer, default=0)
    planned_qty = Column(Integer, default=0)
    remaining_qty = Column(Integer, default=0)
    status = Column(String(30), default="Critical Delay")
    lead_supplier = Column(String(200), nullable=True)
    priority = Column(String(20), default="Normal")
    created_at = Column(DateTime, default=datetime.utcnow)


class PlanningItem(Base):
    __tablename__ = "planning_items"
    id = Column(Integer, primary_key=True, autoincrement=True)
    sku = Column(String(100))
    designation = Column(String(300), nullable=True)
    target_qty = Column(Integer, default=0)
    planned_qty = Column(Integer, default=0)
    variance = Column(Integer, default=0)
    status = Column(String(30), default="In Production")
    week_number = Column(Integer)
    year = Column(Integer)
    created_at = Column(DateTime, default=datetime.utcnow)


class Client(Base):
    __tablename__ = "clients"
    id = Column(Integer, primary_key=True, autoincrement=True)
    code = Column(String(50), unique=True, nullable=False)
    name = Column(String(200))
    contact = Column(String(200), nullable=True)
    address = Column(Text, nullable=True)
    email = Column(String(200), nullable=True)
    phone = Column(String(50), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class Supplier(Base):
    __tablename__ = "suppliers"
    id = Column(Integer, primary_key=True, autoincrement=True)
    code = Column(String(50), unique=True, nullable=False)
    name = Column(String(200))
    contact = Column(String(200), nullable=True)
    address = Column(Text, nullable=True)
    email = Column(String(200), nullable=True)
    phone = Column(String(50), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
