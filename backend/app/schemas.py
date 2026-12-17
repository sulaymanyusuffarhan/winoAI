from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


class Source(BaseModel):
    id: str
    document_id: str
    document_name: str
    excerpt: str
    page: int | None = None
    section: str | None = None
    ministry: str | None = None
    classification: str | None = None
    score: float = 0.0


class TraceStep(BaseModel):
    step: str
    title: str
    detail: str
    status: Literal["complete", "retry", "warning"] = "complete"


class ChatRequest(BaseModel):
    question: str = Field(min_length=2, max_length=4000)
    conversation_id: str | None = None
    mode: Literal["general", "policy", "delivery", "briefing"] = "general"
    document_ids: list[str] = Field(default_factory=list, max_length=50)


class ChatResponse(BaseModel):
    conversation_id: str
    answer: str
    sources: list[Source]
    trace: list[TraceStep]
    retrieval_attempts: int
    model: str
    used_local_fallback: bool = False


class SettingsUpdate(BaseModel):
    lm_studio_url: str = Field(min_length=8, max_length=300)
    chat_model: str = Field(default="", max_length=200)
    embedding_model: str = Field(default="", max_length=200)

    @field_validator("lm_studio_url")
    @classmethod
    def local_urls_only(cls, value: str) -> str:
        from urllib.parse import urlparse

        cleaned = value.rstrip("/")
        parsed = urlparse(cleaned)
        allowed_hosts = {"127.0.0.1", "localhost", "host.docker.internal", "::1"}
        if parsed.scheme not in {"http", "https"} or parsed.hostname not in allowed_hosts:
            raise ValueError("Kwa usalama wa offline, anwani lazima iwe ya localhost pekee.")
        return cleaned


class ConnectionTestRequest(BaseModel):
    lm_studio_url: str | None = None


class ConnectionStatus(BaseModel):
    connected: bool
    base_url: str
    models: list[str] = Field(default_factory=list)
    chat_model: str = ""
    embedding_model: str = ""
    latency_ms: int | None = None
    message: str = ""


class DocumentResponse(BaseModel):
    id: str
    name: str
    file_type: str
    size_bytes: int
    page_count: int
    chunk_count: int
    status: str
    classification: str
    ministry: str
    is_sample: bool | int = False
    error: str | None = None
    uploaded_at: str
    indexed_at: str | None = None


class DashboardResponse(BaseModel):
    documents: dict[str, Any]
    delivery: dict[str, Any]
    recent_documents: list[dict[str, Any]]
    recent_activity: list[dict[str, Any]]
    system: dict[str, Any]
    is_demo: bool = False
