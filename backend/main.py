import asyncio
import logging
import signal
import sys
from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from database import engine, async_session
from models import Base
from config import get_settings
from sqlalchemy import select, text

from routes import auth, sessions, articles, clients, suppliers, config, dashboard, reports, users, events, quality
from routes.events import EventBus


class RequestIDMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        request_id = request.headers.get("X-Request-ID", f"req_{id(request)}")
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response


class StructuredLoggingFilter(logging.Filter):
    def filter(self, record):
        record.timestamp = datetime.utcnow().isoformat()
        return True


def setup_logging(level: str = "info"):
    logger = logging.getLogger("logistique")
    logger.setLevel(getattr(logging, level.upper(), logging.INFO))

    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(logging.Formatter(
        '{"timestamp":"%(timestamp)s","level":"%(levelname)s","logger":"%(name)s","message":"%(message)s"}'
    ))
    handler.addFilter(StructuredLoggingFilter())
    logger.addHandler(handler)

    uvicorn_logger = logging.getLogger("uvicorn")
    uvicorn_logger.addHandler(handler)

    return logger


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger = app.state.logger
    logger.info("Starting Logistique API", extra={"version": "1.0.0"})

    app.state.event_bus = EventBus()

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.execute(text('ALTER TABLE scanned_items ADD COLUMN IF NOT EXISTS qc_required BOOLEAN DEFAULT FALSE'))
        await conn.execute(text('ALTER TABLE scanned_items ADD COLUMN IF NOT EXISTS qc_status VARCHAR(20)'))
        await conn.execute(text('ALTER TABLE scanned_items ADD COLUMN IF NOT EXISTS qc_checked_by VARCHAR(100)'))
        await conn.execute(text('ALTER TABLE scanned_items ADD COLUMN IF NOT EXISTS qc_checked_at TIMESTAMP'))
        await conn.execute(text('ALTER TABLE scanned_items ADD COLUMN IF NOT EXISTS non_conformity_type VARCHAR(100)'))
        await conn.execute(text('ALTER TABLE scanned_items ADD COLUMN IF NOT EXISTS decision_type VARCHAR(100)'))
        await conn.execute(text('ALTER TABLE scanned_items ADD COLUMN IF NOT EXISTS rejected_quantity FLOAT'))
        logger.info("Database initialized")

    async with async_session() as db:
        from models import User
        from auth import get_password_hash

        result = await db.execute(select(User))
        if not result.scalars().first():
            defaults = [
                ("Magasinier", "1234", "Magasinier"),
                ("Superviseur", "1234", "Superviseur"),
                ("Admin", "admin", "Administrateur"),
            ]
            for username, password, role in defaults:
                db.add(User(username=username, password_hash=get_password_hash(password), role=role))
            await db.commit()
            logger.info("Default users created")

    async with async_session() as db:
        from models import RoleRight

        result = await db.execute(select(RoleRight))
        if not result.scalars().first():
            default_rights = [
                {"id": "create_session", "name": "Créer une session (Réception/Livraison)", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": True, "Portail": False}},
                {"id": "import_invoice", "name": "Importer des lignes de facture", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": True, "Portail": False}},
                {"id": "scan_articles", "name": "Scanner des articles", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": True, "Portail": False}},
                {"id": "modifier_quantites_lignes", "name": "Modifier quantités / lignes", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": True, "Portail": False}},
                {"id": "change_session_status", "name": "Changer statut session (Draft→Verified→Completed)", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": True, "Portail": False}},
                {"id": "block_session", "name": "Bloquer / Débloquer une session", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": False, "Portail": False}},
                {"id": "delete_session", "name": "Supprimer une session", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": False, "Portail": False}},
                {"id": "manage_articles", "name": "Gérer les articles (CRUD)", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": False, "Portail": False}},
                {"id": "manage_clients", "name": "Gérer les clients", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": False, "Portail": False}},
                {"id": "manage_suppliers", "name": "Gérer les fournisseurs", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": False, "Portail": False}},
                {"id": "view_dashboard", "name": "Voir Dashboard & KPIs", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": True, "Portail": False}},
                {"id": "generate_report", "name": "Générer rapport de réception", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": True, "Portail": False}},
                {"id": "exporter_donnees_pdf_excel", "name": "Exporter données (PDF/Excel)", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": False, "Portail": False}},
                {"id": "system_config", "name": "Configurer paramètres système", "roles": {"Administrateur": True, "Superviseur": False, "Magasinier": False, "Portail": False}},
                {"id": "manage_kpis", "name": "Gérer KPIs personnalisés", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": False, "Portail": False}},
                {"id": "view_stats", "name": "Voir statistiques sessions", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": True, "Portail": False}},
                {"id": "manage_users", "name": "Gérer les utilisateurs", "roles": {"Administrateur": True, "Superviseur": False, "Magasinier": False, "Portail": False}},
                {"id": "access_settings", "name": "Accès Paramètres & Droits", "roles": {"Administrateur": True, "Superviseur": False, "Magasinier": False, "Portail": False}},
                {"id": "generate_reliquat_report", "name": "Générer rapport reliquats fournisseur", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": True, "Portail": False}},
                {"id": "edit_reliquat_notes", "name": "Saisir décision GD et notes", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": False, "Portail": False}},
                {"id": "verify_reliquat_magasin", "name": "Valider vérification magasin", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": True, "Portail": False}},
                {"id": "export_reliquat_excel", "name": "Exporter rapport litige Excel", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": False, "Portail": False}},
                {"id": "finalize_reliquat_report", "name": "Finaliser / verrouiller rapport", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": False, "Portail": False}},
                {"id": "manage_quality_red_list", "name": "Gerer la liste rouge qualite", "roles": {"Administrateur": True, "Superviseur": True, "Magasinier": False, "Portail": False}},
            ]
            for r in default_rights:
                db.add(RoleRight(feature_id=r["id"], feature_name=r["name"], roles=r["roles"]))
            await db.commit()
            logger.info("Default rights seeded")

    yield

    logger.info("Shutting down Logistique API")
    await engine.dispose()


settings = get_settings()
logger = setup_logging(settings.log_level)

app = FastAPI(
    title="Logistique API",
    version="1.0.0",
    lifespan=lifespan,
)

app.state.logger = logger

app.add_middleware(RequestIDMiddleware)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    expose_headers=["X-Request-ID"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    request_id = request.headers.get("X-Request-ID", "unknown")
    logger.error(
        "Unhandled exception",
        extra={
            "request_id": request_id,
            "method": request.method,
            "path": str(request.url.path),
            "error": str(exc),
        },
    )
    return JSONResponse(
        status_code=500,
        content={
            "title": "INTERNAL_ERROR",
            "status": 500,
            "detail": "Une erreur interne est survenue",
            "request_id": request_id,
        },
    )


@app.exception_handler(404)
async def not_found_handler(request: Request, exc):
    return JSONResponse(
        status_code=404,
        content={
            "title": "NOT_FOUND",
            "status": 404,
            "detail": "Ressource non trouvee",
        },
    )


app.include_router(auth.router)
app.include_router(sessions.router)
app.include_router(articles.router)
app.include_router(clients.router)
app.include_router(suppliers.router)
app.include_router(config.router)
app.include_router(dashboard.router)
app.include_router(reports.router)
app.include_router(users.router)
app.include_router(events.router)
app.include_router(quality.router)


@app.get("/api/health")
async def health_check():
    return {"status": "ok", "version": "1.0.0"}


@app.get("/api/ready")
async def readiness_check():
    try:
        async with async_session() as db:
            await db.execute(select(1))
        return {"status": "ok", "database": "connected"}
    except Exception as e:
        return JSONResponse(
            status_code=503,
            content={"status": "degraded", "database": str(e)},
        )


def graceful_shutdown(signum, frame):
    logger.info(f"Received signal {signum}, shutting down gracefully")
    sys.exit(0)


signal.signal(signal.SIGTERM, graceful_shutdown)
signal.signal(signal.SIGINT, graceful_shutdown)
