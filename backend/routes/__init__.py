from .auth import router as auth_router
from .sessions import router as sessions_router
from .articles import router as articles_router
from .clients import router as clients_router
from .suppliers import router as suppliers_router
from .config import router as config_router
from .dashboard import router as dashboard_router
from .reports import router as reports_router
from .users import router as users_router
from .events import router as events_router
from .quality import router as quality_router
from .articles import router as articles_router
from .clients import router as clients_router
from .suppliers import router as suppliers_router
from .config import router as config_router
from .dashboard import router as dashboard_router
from .reports import router as reports_router
from .users import router as users_router
from .events import router as events_router
from .quality import router as quality_router

__all__ = [
    "auth_router",
    "sessions_router",
    "articles_router",
    "clients_router",
    "suppliers_router",
    "config_router",
    "dashboard_router",
    "reports_router",
    "users_router",
    "events_router",
    "quality_router",
]