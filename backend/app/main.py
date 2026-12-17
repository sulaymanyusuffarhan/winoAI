from __future__ import annotations

import asyncio
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Any

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import get_settings
from .database import Database
from .schemas import ChatRequest, ChatResponse, ConnectionStatus, DashboardResponse, SettingsUpdate
from .services.document_parser import DocumentParser, SUPPORTED_EXTENSIONS
from .services.embeddings import EmbeddingService
from .services.ingestion import DuplicateDocumentError, IngestionService
from .services.lm_studio import LMStudioClient
from .services.rag_agent import AgenticRAG
from .services.semantic_chunker import SemanticChunker
from .services.vector_store import VectorStore

settings = get_settings()
database = Database(settings.database_path)
lm_studio = LMStudioClient(settings, database)
embeddings = EmbeddingService(lm_studio)
vector_store = VectorStore(settings.vector_path)
parser = DocumentParser()
chunker = SemanticChunker(embeddings)
ingestion = IngestionService(settings, database, parser, chunker, vector_store)
agent = AgenticRAG(settings, database, lm_studio, embeddings, vector_store)


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.ensure_directories()
    yield
    vector_store.close()


app = FastAPI(
    title="Kioo AI Local API",
    description="Offline policy and delivery document intelligence",
    version=settings.app_version,
    lifespan=lifespan,
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.middleware("http")
async def local_security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: blob:; connect-src 'self'; font-src 'self' data:; "
        "object-src 'none'; base-uri 'none'; form-action 'self'"
    )
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/api/health")
def health() -> dict[str, Any]:
    stats = database.document_stats()
    return {
        "status": "ok",
        "app": settings.app_name,
        "version": settings.app_version,
        "offline": True,
        "documents": stats["total"],
        "vectors": vector_store.count(),
    }


@app.get("/api/status", response_model=ConnectionStatus)
def connection_status() -> dict[str, Any]:
    return lm_studio.status().__dict__


@app.get("/api/settings")
def get_local_settings() -> dict[str, Any]:
    status = lm_studio.status()
    return {
        "lm_studio_url": lm_studio.base_url,
        "chat_model": lm_studio.chat_model,
        "embedding_model": lm_studio.embedding_model,
        "data_directory": str(settings.data_dir.resolve()),
        "vector_store": "Qdrant Embedded",
        "supported_files": sorted(extension.lstrip(".").upper() for extension in SUPPORTED_EXTENSIONS),
        "max_upload_mb": settings.max_upload_mb,
        "connection": status.__dict__,
    }


@app.put("/api/settings")
def update_local_settings(payload: SettingsUpdate) -> dict[str, Any]:
    database.set_settings(
        {
            "lm_studio_url": payload.lm_studio_url,
            "chat_model": payload.chat_model,
            "embedding_model": payload.embedding_model,
        }
    )
    status = lm_studio.status(payload.lm_studio_url)
    database.add_activity("settings", "Mipangilio ya AI imesasishwa", payload.lm_studio_url)
    return {"saved": True, "connection": status.__dict__}


@app.post("/api/settings/test", response_model=ConnectionStatus)
def test_connection(payload: dict[str, str] | None = None) -> dict[str, Any]:
    base_url = (payload or {}).get("lm_studio_url") or lm_studio.base_url
    # Validate with the same local-only policy used by persistent settings.
    try:
        checked = SettingsUpdate(
            lm_studio_url=base_url,
            chat_model=lm_studio.chat_model,
            embedding_model=lm_studio.embedding_model,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return lm_studio.status(checked.lm_studio_url).__dict__


@app.get("/api/dashboard", response_model=DashboardResponse)
def dashboard() -> dict[str, Any]:
    document_stats = database.document_stats()
    delivery = database.delivery_summary()
    status = lm_studio.status()
    return {
        "documents": document_stats,
        "delivery": delivery,
        "recent_documents": database.list_documents(limit=5),
        "recent_activity": database.list_activities(limit=8),
        "system": {
            "ai_connected": status.connected,
            "ai_model": status.chat_model,
            "embedding_model": status.embedding_model,
            "vector_store": "Qdrant Embedded",
            "offline": True,
            "latency_ms": status.latency_ms,
        },
        "is_demo": bool(document_stats["total"] and all(bool(doc["is_sample"]) for doc in database.list_documents(limit=1000))),
    }


@app.get("/api/documents")
def list_documents(
    search: str = Query(default="", max_length=200),
    status: str = Query(default="", max_length=30),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    documents = database.list_documents(search=search, status=status, limit=limit, offset=offset)
    return {"items": documents, "count": len(documents), "stats": database.document_stats()}


async def _read_upload(upload: UploadFile) -> bytes:
    maximum = settings.max_upload_mb * 1024 * 1024
    content = bytearray()
    while chunk := await upload.read(1024 * 1024):
        content.extend(chunk)
        if len(content) > maximum:
            raise HTTPException(
                status_code=413,
                detail=f"Faili ni kubwa kuliko kiwango cha {settings.max_upload_mb} MB.",
            )
    if not content:
        raise HTTPException(status_code=400, detail="Faili halina data.")
    return bytes(content)


@app.post("/api/documents")
async def upload_documents(
    files: Annotated[list[UploadFile], File(description="PDF, DOCX, TXT, MD, CSV or XLSX")],
    classification: Annotated[str, Form()] = "Ndani",
    ministry: Annotated[str, Form()] = "Haijabainishwa",
) -> dict[str, Any]:
    results: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []
    for upload in files:
        filename = upload.filename or "document.txt"
        extension = Path(filename).suffix.lower()
        if extension not in SUPPORTED_EXTENSIONS:
            errors.append({"filename": filename, "error": "Aina hii ya faili haitumiki."})
            continue
        try:
            content = await _read_upload(upload)
            document = await asyncio.to_thread(
                ingestion.ingest_bytes,
                filename,
                content,
                classification=classification[:80],
                ministry=ministry[:160],
            )
            results.append(document)
        except DuplicateDocumentError as exc:
            errors.append({"filename": filename, "error": str(exc)})
        except HTTPException:
            raise
        except Exception as exc:
            errors.append({"filename": filename, "error": str(exc)[:300]})
        finally:
            await upload.close()
    if not results and errors:
        return JSONResponse(status_code=422, content={"items": [], "errors": errors})
    return {"items": results, "errors": errors}


@app.delete("/api/documents/{document_id}")
def delete_document(document_id: str) -> dict[str, Any]:
    deleted = ingestion.delete(document_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Nyaraka haijapatikana.")
    return {"deleted": True, "document": deleted}


@app.get("/api/documents/{document_id}/download")
def download_document(document_id: str):
    document = database.get_document(document_id)
    if not document:
        raise HTTPException(status_code=404, detail="Nyaraka haijapatikana.")
    path = Path(document["stored_path"])
    if not path.exists():
        raise HTTPException(status_code=404, detail="Faili halipo tena kwenye hifadhi ya ndani.")
    return FileResponse(path, filename=document["name"], media_type="application/octet-stream")


@app.post("/api/demo/seed")
def seed_demo() -> dict[str, Any]:
    samples_dir = Path(__file__).resolve().parents[2] / "samples"
    documents = ingestion.seed_samples(samples_dir)
    return {"seeded": len(documents), "documents": documents}


@app.get("/api/delivery")
def delivery_items(limit: int = Query(default=100, ge=1, le=500)) -> dict[str, Any]:
    return {
        "summary": database.delivery_summary(),
        "items": database.list_delivery_items(limit=limit),
    }


@app.post("/api/chat", response_model=ChatResponse)
async def chat(payload: ChatRequest) -> dict[str, Any]:
    result = await asyncio.to_thread(
        agent.run,
        question=payload.question,
        conversation_id=payload.conversation_id,
        mode=payload.mode,
        document_ids=payload.document_ids,
    )
    return {
        "conversation_id": result["conversation_id"],
        "answer": result["answer"],
        "sources": result.get("sources", []),
        "trace": result.get("trace", []),
        "retrieval_attempts": result.get("attempts", 1),
        "model": result.get("model") or "kioo-extractive",
        "used_local_fallback": result.get("used_local_fallback", False),
    }


@app.get("/api/conversations")
def conversations() -> dict[str, Any]:
    return {"items": database.list_conversations()}


@app.get("/api/conversations/{conversation_id}")
def conversation(conversation_id: str) -> dict[str, Any]:
    item = database.get_conversation(conversation_id)
    if not item:
        raise HTTPException(status_code=404, detail="Mazungumzo hayajapatikana.")
    return {"conversation": item, "messages": database.list_messages(conversation_id)}


# A production build is served by FastAPI, keeping browser requests same-origin.
frontend_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if frontend_dist.exists():
    assets_dir = frontend_dist / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        requested = frontend_dist / full_path
        if full_path and requested.is_file() and frontend_dist in requested.resolve().parents:
            return FileResponse(requested)
        return FileResponse(frontend_dist / "index.html")
else:
    @app.get("/", include_in_schema=False)
    def api_root():
        return {
            "name": settings.app_name,
            "message": "API iko tayari. Endesha frontend kwa npm run dev.",
            "docs": "/api/docs",
        }
