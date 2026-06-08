from datetime import date, datetime
from typing import Optional
from pydantic import BaseModel

# Auth
class LoginRequest(BaseModel):
    username: str
    password: str

class LoginResponse(BaseModel):
    token: str
    user: dict

# Order
class OrderCreate(BaseModel):
    reference: str
    article_code: str
    designation: Optional[str] = None
    quantity: int
    delivery_date: Optional[date] = None
    status: Optional[str] = "In Production"

class OrderOut(BaseModel):
    id: int
    reference: str
    article_code: str
    designation: Optional[str]
    quantity: int
    delivery_date: Optional[date]
    status: str
    created_at: datetime
    model_config = {"from_attributes": True}

class OrderStats(BaseModel):
    total: int
    active: int
    delayed: int
    completed: int

# Article
class ArticleCreate(BaseModel):
    code: str
    designation: Optional[str] = None
    category: Optional[str] = "General"
    unit: Optional[str] = "unite"
    weight: Optional[float] = 0.0
    stock_level: Optional[int] = 0
    safety_stock: Optional[int] = 0
    status: Optional[str] = "ACTIVE"
    supplier_name: Optional[str] = None
    location: Optional[str] = None
    internal_code: Optional[str] = None
    production_time_min: Optional[int] = None

class ArticleOut(BaseModel):
    id: int
    code: str
    designation: Optional[str]
    category: Optional[str]
    unit: Optional[str]
    weight: Optional[float]
    stock_level: Optional[int]
    safety_stock: Optional[int]
    status: Optional[str]
    supplier_name: Optional[str]
    location: Optional[str]
    internal_code: Optional[str]
    production_time_min: Optional[int]
    created_at: datetime
    model_config = {"from_attributes": True}

class ArticleMovementOut(BaseModel):
    id: int
    article_id: int
    type: str
    quantity: int
    reference: Optional[str]
    moved_at: date
    model_config = {"from_attributes": True}

# ProductionLine
class ProductionLineCreate(BaseModel):
    code: str
    name: str
    supervisor: Optional[str] = None
    target_units: Optional[int] = 0
    completed_units: Optional[int] = 0
    status: Optional[str] = "EN COURS"

class ProductionLineOut(BaseModel):
    id: int
    code: str
    name: str
    supervisor: Optional[str]
    target_units: int
    completed_units: int
    status: str
    created_at: datetime
    model_config = {"from_attributes": True}

# Backlog
class BacklogCreate(BaseModel):
    article_code: str
    designation: Optional[str] = None
    category: Optional[str] = None
    ordered_qty: Optional[int] = 0
    planned_qty: Optional[int] = 0
    remaining_qty: Optional[int] = 0
    status: Optional[str] = "Critical Delay"
    lead_supplier: Optional[str] = None
    priority: Optional[str] = "Normal"

class BacklogOut(BaseModel):
    id: int
    article_code: str
    designation: Optional[str]
    category: Optional[str]
    ordered_qty: int
    planned_qty: int
    remaining_qty: int
    status: str
    lead_supplier: Optional[str]
    priority: str
    created_at: datetime
    model_config = {"from_attributes": True}

class BacklogStats(BaseModel):
    total_backlog: int
    planning_coverage_pct: float
    critical_priority: int
    avg_lead_time_days: float

# Planning
class PlanningCreate(BaseModel):
    sku: str
    designation: Optional[str] = None
    target_qty: Optional[int] = 0
    planned_qty: Optional[int] = 0
    variance: Optional[int] = 0
    status: Optional[str] = "In Production"
    week_number: int
    year: int

class PlanningOut(BaseModel):
    id: int
    sku: str
    designation: Optional[str]
    target_qty: int
    planned_qty: int
    variance: int
    status: str
    week_number: int
    year: int
    created_at: datetime
    model_config = {"from_attributes": True}

class PlanningStats(BaseModel):
    total_articles: int
    total_units: int
    capacity_used_pct: float
    completed: int
    in_production: int
    delayed: int

# Client
class ClientCreate(BaseModel):
    code: str
    name: str
    contact: Optional[str] = None
    address: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None

class ClientOut(BaseModel):
    id: int
    code: str
    name: str
    contact: Optional[str]
    address: Optional[str]
    email: Optional[str]
    phone: Optional[str]
    created_at: datetime
    model_config = {"from_attributes": True}

# Supplier
class SupplierCreate(BaseModel):
    code: str
    name: str
    contact: Optional[str] = None
    address: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None

class SupplierOut(BaseModel):
    id: int
    code: str
    name: str
    contact: Optional[str]
    address: Optional[str]
    email: Optional[str]
    phone: Optional[str]
    created_at: datetime
    model_config = {"from_attributes": True}

# Dashboard
class DashboardStats(BaseModel):
    active_orders: int
    delayed_items: int
    global_efficiency: float
    production_lines: list
    weekly_trend: list
    recent_activity: list
