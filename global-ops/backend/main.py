from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from database import engine, Base
from config import get_settings
from routes import auth, orders, articles, production_lines, backlog, planning, clients, suppliers, dashboard

settings = get_settings()

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Global Ops API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(orders.router)
app.include_router(articles.router)
app.include_router(production_lines.router)
app.include_router(backlog.router)
app.include_router(planning.router)
app.include_router(clients.router)
app.include_router(suppliers.router)
app.include_router(dashboard.router)

@app.get("/api/health")
def health_check():
    return {"status": "ok", "version": "1.0.0"}

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(status_code=500, content={"detail": str(exc)})

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=settings.port)
