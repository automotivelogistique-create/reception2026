import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import os

from database import engine, async_session
from models import Base

from routes import auth, sessions, articles, clients, suppliers, config, dashboard, reports, users


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with async_session() as db:
        from sqlalchemy import select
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

    yield


app = FastAPI(title="Logistique API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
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


@app.get("/api/health")
async def health_check():
    return {"status": "ok", "version": "1.0.0"}
