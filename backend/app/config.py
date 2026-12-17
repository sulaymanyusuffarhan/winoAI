from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings. All persistent paths are local by design."""

    app_name: str = "Kioo AI"
    app_version: str = "0.1.0"
    api_prefix: str = "/api"
    data_dir: Path = Path("data")
    max_upload_mb: int = 40
    lm_studio_url: str = "http://127.0.0.1:1234/v1"
    lm_studio_chat_model: str = ""
    lm_studio_embedding_model: str = ""
    request_timeout_seconds: float = 90.0
    retrieval_limit: int = 7
    max_retrieval_attempts: int = 2
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    model_config = SettingsConfigDict(
        env_file=(".env", "backend/.env"),
        env_prefix="KIOO_",
        extra="ignore",
    )

    @property
    def database_path(self) -> Path:
        return self.data_dir / "kioo.db"

    @property
    def vector_path(self) -> Path:
        return self.data_dir / "qdrant"

    @property
    def upload_path(self) -> Path:
        return self.data_dir / "uploads"

    @property
    def origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]

    def ensure_directories(self) -> None:
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.vector_path.mkdir(parents=True, exist_ok=True)
        self.upload_path.mkdir(parents=True, exist_ok=True)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    settings = Settings()
    settings.ensure_directories()
    return settings
