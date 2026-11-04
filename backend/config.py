from pydantic_settings import BaseSettings
from functools import lru_cache
import os


class Settings(BaseSettings):
    database_url: str = "postgresql+asyncpg://logistique:logistique_pass@postgres:5432/logistique_db"
    jwt_secret: str = "super-secret-jwt-key-change-in-production"
    jwt_algorithm: str = "HS256"
    jwt_expires_minutes: int = 60
    port: int = 8000
    log_level: str = "info"
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:8080", "http://127.0.0.1:3000", "http://127.0.0.1:8080", "http://192.168.100.107:8080"]

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        # Parse CORS_ORIGINS from env if provided (comma-separated)
        env_cors = os.getenv("CORS_ORIGINS")
        if env_cors:
            self.cors_origins = [origin.strip() for origin in env_cors.split(",") if origin.strip()]


@lru_cache()
def get_settings() -> Settings:
    return Settings()
