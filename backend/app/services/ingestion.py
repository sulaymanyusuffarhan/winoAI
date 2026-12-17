from __future__ import annotations

import hashlib
import shutil
import uuid
from pathlib import Path
from typing import Any

from ..config import Settings
from ..database import Database, utc_now
from .document_parser import DocumentParser
from .semantic_chunker import SemanticChunk, SemanticChunker
from .vector_store import VectorStore


class DuplicateDocumentError(ValueError):
    def __init__(self, document: dict[str, Any]):
        super().__init__(f"Faili hili tayari lipo kama “{document['name']}”.")
        self.document = document


class IngestionService:
    def __init__(
        self,
        settings: Settings,
        database: Database,
        parser: DocumentParser,
        chunker: SemanticChunker,
        vector_store: VectorStore,
    ):
        self.settings = settings
        self.database = database
        self.parser = parser
        self.chunker = chunker
        self.vector_store = vector_store

    @staticmethod
    def _safe_name(filename: str) -> str:
        name = Path(filename).name.replace("\x00", "").strip()
        return name[:240] or "document.txt"

    def ingest_bytes(
        self,
        filename: str,
        content: bytes,
        *,
        classification: str = "Ndani",
        ministry: str = "Haijabainishwa",
        is_sample: bool = False,
    ) -> dict[str, Any]:
        safe_name = self._safe_name(filename)
        checksum = hashlib.sha256(content).hexdigest()
        existing = self.database.find_document_by_checksum(checksum)
        if existing:
            raise DuplicateDocumentError(existing)

        document_id = str(uuid.uuid4())
        extension = Path(safe_name).suffix.lower()
        stored_path = self.settings.upload_path / f"{document_id}{extension}"
        stored_path.write_bytes(content)
        document = self.database.create_document(
            {
                "id": document_id,
                "name": safe_name,
                "file_type": extension.lstrip(".").upper() or "FILE",
                "size_bytes": len(content),
                "classification": classification,
                "ministry": ministry,
                "checksum": checksum,
                "stored_path": str(stored_path),
                "is_sample": is_sample,
            }
        )

        try:
            parsed = self.parser.parse(stored_path)
            chunks = self.chunker.chunk(parsed)
            if not chunks:
                raise ValueError("Hakuna vipande vya taarifa vilivyoweza kutengenezwa.")
            # Store semantic vectors and a dependency-free backup index. This keeps
            # documents searchable if LM Studio is later stopped or the model changes.
            self.vector_store.index_chunks(document, chunks)
            if not all(chunk.used_fallback for chunk in chunks):
                backup = self.chunker.embeddings.fallback_embed([chunk.text for chunk in chunks])
                backup_chunks = [
                    SemanticChunk(
                        text=chunk.text,
                        vector=backup.vectors[index],
                        page=chunk.page,
                        section=chunk.section,
                        chunk_index=chunk.chunk_index,
                        embedding_model=backup.model,
                        used_fallback=True,
                    )
                    for index, chunk in enumerate(chunks)
                ]
                self.vector_store.index_chunks(document, backup_chunks)
            indexed = len(chunks)
            if parsed.delivery_items:
                self.database.replace_delivery_items(
                    document_id,
                    parsed.delivery_items,
                    is_sample=is_sample,
                )
            document = self.database.update_document(
                document_id,
                page_count=parsed.page_count,
                chunk_count=indexed,
                status="ready",
                indexed_at=utc_now(),
                error=None,
            ) or document
            detail = f"Vipande {indexed} • {ministry}"
            if parsed.delivery_items:
                detail += f" • viashiria {len(parsed.delivery_items)}"
            self.database.add_activity("document", f"Nyaraka imeongezwa: {safe_name}", detail)
            return document
        except Exception as exc:
            self.vector_store.delete_document(document_id)
            self.database.update_document(
                document_id,
                status="error",
                error=str(exc)[:500],
                indexed_at=utc_now(),
            )
            self.database.add_activity("error", f"Imeshindwa kuchakata: {safe_name}", str(exc)[:200])
            raise

    def delete(self, document_id: str) -> dict[str, Any] | None:
        document = self.database.get_document(document_id)
        if not document:
            return None
        self.vector_store.delete_document(document_id)
        deleted = self.database.delete_document(document_id)
        try:
            Path(document["stored_path"]).unlink(missing_ok=True)
        except OSError:
            pass
        self.database.add_activity("delete", f"Nyaraka imeondolewa: {document['name']}", "")
        return deleted

    def seed_samples(self, samples_dir: Path) -> list[dict[str, Any]]:
        sample_specs = [
            ("sera_uchumi_kidijitali_sample.md", "Ofisi ya Sera na Mipango"),
            ("delivery_metrics_sample.csv", "Ofisi ya Ufuatiliaji wa Utekelezaji"),
            ("taarifa_ya_afya_sample.md", "Wizara ya Afya"),
        ]
        created: list[dict[str, Any]] = []
        for filename, ministry in sample_specs:
            path = samples_dir / filename
            if not path.exists():
                continue
            try:
                created.append(
                    self.ingest_bytes(
                        filename,
                        path.read_bytes(),
                        classification="Mfano",
                        ministry=ministry,
                        is_sample=True,
                    )
                )
            except DuplicateDocumentError as exc:
                created.append(exc.document)
        return created
