from __future__ import annotations

import threading
import uuid
from pathlib import Path
from typing import Any

from qdrant_client import QdrantClient, models

from .semantic_chunker import SemanticChunk


class VectorStore:
    """Embedded Qdrant store. No Qdrant server or network is required."""

    collection_prefix = "kioo_chunks"

    def __init__(self, path: Path):
        path.mkdir(parents=True, exist_ok=True)
        self.client = QdrantClient(path=str(path))
        self._lock = threading.RLock()

    def _collection_name(self, dimension: int) -> str:
        return f"{self.collection_prefix}_{dimension}"

    def _ensure_collection(self, dimension: int) -> str:
        name = self._collection_name(dimension)
        with self._lock:
            if not self.client.collection_exists(name):
                self.client.create_collection(
                    collection_name=name,
                    vectors_config=models.VectorParams(size=dimension, distance=models.Distance.COSINE),
                )
        return name

    def index_chunks(self, document: dict[str, Any], chunks: list[SemanticChunk]) -> int:
        if not chunks:
            return 0
        grouped: dict[int, list[SemanticChunk]] = {}
        for chunk in chunks:
            grouped.setdefault(len(chunk.vector), []).append(chunk)

        for dimension, dimension_chunks in grouped.items():
            if not dimension:
                continue
            collection = self._ensure_collection(dimension)
            points: list[models.PointStruct] = []
            for chunk in dimension_chunks:
                point_id = str(uuid.uuid5(uuid.UUID(document["id"]), str(chunk.chunk_index)))
                points.append(
                    models.PointStruct(
                        id=point_id,
                        vector=chunk.vector,
                        payload={
                            "document_id": document["id"],
                            "document_name": document["name"],
                            "file_type": document["file_type"],
                            "text": chunk.text,
                            "page": chunk.page,
                            "section": chunk.section,
                            "chunk_index": chunk.chunk_index,
                            "ministry": document["ministry"],
                            "classification": document["classification"],
                            "uploaded_at": document["uploaded_at"],
                            "embedding_model": chunk.embedding_model,
                            "used_fallback": chunk.used_fallback,
                            "is_sample": bool(document.get("is_sample", False)),
                        },
                    )
                )
            with self._lock:
                for start in range(0, len(points), 64):
                    self.client.upsert(
                        collection_name=collection,
                        points=points[start : start + 64],
                        wait=True,
                    )
        return len(chunks)

    def search(
        self,
        vector: list[float],
        *,
        limit: int = 7,
        document_ids: list[str] | None = None,
    ) -> list[dict[str, Any]]:
        if not vector:
            return []
        collection = self._collection_name(len(vector))
        if not self.client.collection_exists(collection):
            return []
        query_filter = None
        if document_ids:
            query_filter = models.Filter(
                must=[
                    models.FieldCondition(
                        key="document_id",
                        match=models.MatchAny(any=document_ids),
                    )
                ]
            )
        with self._lock:
            result = self.client.query_points(
                collection_name=collection,
                query=vector,
                query_filter=query_filter,
                limit=limit,
                with_payload=True,
                with_vectors=False,
            )
        matches: list[dict[str, Any]] = []
        for point in result.points:
            payload = dict(point.payload or {})
            matches.append({"id": str(point.id), "score": float(point.score), **payload})
        return matches

    def delete_document(self, document_id: str) -> None:
        with self._lock:
            for collection in self.client.get_collections().collections:
                if not collection.name.startswith(self.collection_prefix):
                    continue
                self.client.delete(
                    collection_name=collection.name,
                    points_selector=models.FilterSelector(
                        filter=models.Filter(
                            must=[
                                models.FieldCondition(
                                    key="document_id",
                                    match=models.MatchValue(value=document_id),
                                )
                            ]
                        )
                    ),
                    wait=True,
                )

    def count(self) -> int:
        total = 0
        with self._lock:
            for collection in self.client.get_collections().collections:
                if collection.name.startswith(self.collection_prefix):
                    total += int(self.client.count(collection.name, exact=True).count)
        return total

    def close(self) -> None:
        self.client.close()
