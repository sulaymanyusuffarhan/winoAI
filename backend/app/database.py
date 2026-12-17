from __future__ import annotations

import json
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Iterator


def utc_now() -> str:
    return datetime.now(UTC).isoformat()


class Database:
    """Small, auditable SQLite repository for local metadata.

    The document body and vectors never leave the machine. SQLite is used only
    for metadata, activity, settings, conversations and delivery indicators.
    """

    def __init__(self, path: Path):
        self.path = path
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._write_lock = threading.RLock()
        self._initialise()

    @contextmanager
    def connection(self) -> Iterator[sqlite3.Connection]:
        connection = sqlite3.connect(self.path, timeout=30, check_same_thread=False)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA journal_mode = WAL")
        try:
            yield connection
            connection.commit()
        finally:
            connection.close()

    def _initialise(self) -> None:
        with self._write_lock, self.connection() as connection:
            connection.executescript(
                """
                CREATE TABLE IF NOT EXISTS documents (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    file_type TEXT NOT NULL,
                    size_bytes INTEGER NOT NULL DEFAULT 0,
                    page_count INTEGER NOT NULL DEFAULT 0,
                    chunk_count INTEGER NOT NULL DEFAULT 0,
                    status TEXT NOT NULL DEFAULT 'processing',
                    classification TEXT NOT NULL DEFAULT 'Ndani',
                    ministry TEXT NOT NULL DEFAULT 'Haijabainishwa',
                    checksum TEXT NOT NULL,
                    stored_path TEXT NOT NULL,
                    is_sample INTEGER NOT NULL DEFAULT 0,
                    error TEXT,
                    uploaded_at TEXT NOT NULL,
                    indexed_at TEXT
                );

                CREATE INDEX IF NOT EXISTS idx_documents_uploaded
                    ON documents(uploaded_at DESC);

                CREATE TABLE IF NOT EXISTS activities (
                    id TEXT PRIMARY KEY,
                    kind TEXT NOT NULL,
                    title TEXT NOT NULL,
                    detail TEXT,
                    created_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_activities_created
                    ON activities(created_at DESC);

                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS delivery_items (
                    id TEXT PRIMARY KEY,
                    document_id TEXT,
                    mda TEXT NOT NULL,
                    initiative TEXT NOT NULL,
                    indicator TEXT NOT NULL,
                    target REAL NOT NULL DEFAULT 0,
                    actual REAL NOT NULL DEFAULT 0,
                    unit TEXT NOT NULL DEFAULT '%',
                    status TEXT NOT NULL DEFAULT 'on_track',
                    due_date TEXT,
                    owner TEXT,
                    updated_at TEXT NOT NULL,
                    is_sample INTEGER NOT NULL DEFAULT 0,
                    FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_delivery_mda ON delivery_items(mda);

                CREATE TABLE IF NOT EXISTS conversations (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    mode TEXT NOT NULL DEFAULT 'general',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS messages (
                    id TEXT PRIMARY KEY,
                    conversation_id TEXT NOT NULL,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    sources_json TEXT NOT NULL DEFAULT '[]',
                    trace_json TEXT NOT NULL DEFAULT '[]',
                    created_at TEXT NOT NULL,
                    FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
                );
                """
            )

    @staticmethod
    def _row(row: sqlite3.Row | None) -> dict[str, Any] | None:
        return dict(row) if row else None

    def create_document(self, data: dict[str, Any]) -> dict[str, Any]:
        document_id = data.get("id") or str(uuid.uuid4())
        now = utc_now()
        record = {
            "id": document_id,
            "name": data["name"],
            "file_type": data["file_type"],
            "size_bytes": data.get("size_bytes", 0),
            "page_count": data.get("page_count", 0),
            "chunk_count": data.get("chunk_count", 0),
            "status": data.get("status", "processing"),
            "classification": data.get("classification", "Ndani"),
            "ministry": data.get("ministry", "Haijabainishwa"),
            "checksum": data["checksum"],
            "stored_path": data["stored_path"],
            "is_sample": int(bool(data.get("is_sample", False))),
            "error": data.get("error"),
            "uploaded_at": data.get("uploaded_at", now),
            "indexed_at": data.get("indexed_at"),
        }
        with self._write_lock, self.connection() as connection:
            connection.execute(
                """
                INSERT INTO documents (
                    id, name, file_type, size_bytes, page_count, chunk_count,
                    status, classification, ministry, checksum, stored_path,
                    is_sample, error, uploaded_at, indexed_at
                ) VALUES (
                    :id, :name, :file_type, :size_bytes, :page_count, :chunk_count,
                    :status, :classification, :ministry, :checksum, :stored_path,
                    :is_sample, :error, :uploaded_at, :indexed_at
                )
                """,
                record,
            )
        return record

    def update_document(self, document_id: str, **changes: Any) -> dict[str, Any] | None:
        allowed = {"page_count", "chunk_count", "status", "error", "indexed_at"}
        values = {key: value for key, value in changes.items() if key in allowed}
        if not values:
            return self.get_document(document_id)
        assignments = ", ".join(f"{key} = :{key}" for key in values)
        values["id"] = document_id
        with self._write_lock, self.connection() as connection:
            connection.execute(f"UPDATE documents SET {assignments} WHERE id = :id", values)
        return self.get_document(document_id)

    def get_document(self, document_id: str) -> dict[str, Any] | None:
        with self.connection() as connection:
            row = connection.execute("SELECT * FROM documents WHERE id = ?", (document_id,)).fetchone()
        return self._row(row)

    def find_document_by_checksum(self, checksum: str) -> dict[str, Any] | None:
        with self.connection() as connection:
            row = connection.execute(
                "SELECT * FROM documents WHERE checksum = ? AND status != 'error' LIMIT 1",
                (checksum,),
            ).fetchone()
        return self._row(row)

    def list_documents(
        self,
        *,
        search: str = "",
        status: str = "",
        limit: int = 100,
        offset: int = 0,
    ) -> list[dict[str, Any]]:
        clauses: list[str] = []
        params: list[Any] = []
        if search:
            clauses.append("(name LIKE ? OR ministry LIKE ?)")
            term = f"%{search}%"
            params.extend([term, term])
        if status:
            clauses.append("status = ?")
            params.append(status)
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        params.extend([limit, offset])
        with self.connection() as connection:
            rows = connection.execute(
                f"SELECT * FROM documents {where} ORDER BY uploaded_at DESC LIMIT ? OFFSET ?",
                params,
            ).fetchall()
        return [dict(row) for row in rows]

    def delete_document(self, document_id: str) -> dict[str, Any] | None:
        document = self.get_document(document_id)
        if not document:
            return None
        with self._write_lock, self.connection() as connection:
            connection.execute("DELETE FROM documents WHERE id = ?", (document_id,))
        return document

    def document_stats(self) -> dict[str, Any]:
        with self.connection() as connection:
            row = connection.execute(
                """
                SELECT COUNT(*) AS total,
                       COALESCE(SUM(chunk_count), 0) AS chunks,
                       COALESCE(SUM(size_bytes), 0) AS bytes,
                       COALESCE(SUM(CASE WHEN status = 'ready' THEN 1 ELSE 0 END), 0) AS ready,
                       COALESCE(SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END), 0) AS errors
                FROM documents
                """
            ).fetchone()
        return dict(row)

    def add_activity(self, kind: str, title: str, detail: str = "") -> dict[str, Any]:
        record = {
            "id": str(uuid.uuid4()),
            "kind": kind,
            "title": title,
            "detail": detail,
            "created_at": utc_now(),
        }
        with self._write_lock, self.connection() as connection:
            connection.execute(
                "INSERT INTO activities (id, kind, title, detail, created_at) VALUES (:id, :kind, :title, :detail, :created_at)",
                record,
            )
        return record

    def list_activities(self, limit: int = 10) -> list[dict[str, Any]]:
        with self.connection() as connection:
            rows = connection.execute(
                "SELECT * FROM activities ORDER BY created_at DESC LIMIT ?", (limit,)
            ).fetchall()
        return [dict(row) for row in rows]

    def get_setting(self, key: str, default: str = "") -> str:
        with self.connection() as connection:
            row = connection.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
        return str(row["value"]) if row else default

    def get_settings(self) -> dict[str, str]:
        with self.connection() as connection:
            rows = connection.execute("SELECT key, value FROM settings").fetchall()
        return {str(row["key"]): str(row["value"]) for row in rows}

    def set_settings(self, values: dict[str, str]) -> None:
        now = utc_now()
        with self._write_lock, self.connection() as connection:
            connection.executemany(
                """
                INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
                """,
                [(key, value, now) for key, value in values.items()],
            )

    def replace_delivery_items(self, document_id: str, items: list[dict[str, Any]], is_sample: bool = False) -> int:
        now = utc_now()
        records = []
        for item in items:
            records.append(
                (
                    str(uuid.uuid4()),
                    document_id,
                    item["mda"],
                    item["initiative"],
                    item["indicator"],
                    float(item.get("target", 0)),
                    float(item.get("actual", 0)),
                    item.get("unit", "%"),
                    item.get("status", "on_track"),
                    item.get("due_date", ""),
                    item.get("owner", ""),
                    now,
                    int(is_sample),
                )
            )
        with self._write_lock, self.connection() as connection:
            connection.execute("DELETE FROM delivery_items WHERE document_id = ?", (document_id,))
            connection.executemany(
                """
                INSERT INTO delivery_items (
                    id, document_id, mda, initiative, indicator, target, actual,
                    unit, status, due_date, owner, updated_at, is_sample
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                records,
            )
        return len(records)

    def list_delivery_items(self, limit: int = 100) -> list[dict[str, Any]]:
        with self.connection() as connection:
            rows = connection.execute(
                """
                SELECT *, CASE WHEN target > 0 THEN ROUND(actual * 100.0 / target, 1) ELSE 0 END AS progress
                FROM delivery_items
                ORDER BY
                    CASE status WHEN 'critical' THEN 0 WHEN 'at_risk' THEN 1 ELSE 2 END,
                    updated_at DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
        return [dict(row) for row in rows]

    def delivery_summary(self) -> dict[str, Any]:
        with self.connection() as connection:
            summary = connection.execute(
                """
                SELECT COUNT(*) AS total,
                       COALESCE(SUM(CASE WHEN status = 'on_track' THEN 1 ELSE 0 END), 0) AS on_track,
                       COALESCE(SUM(CASE WHEN status = 'at_risk' THEN 1 ELSE 0 END), 0) AS at_risk,
                       COALESCE(SUM(CASE WHEN status = 'critical' THEN 1 ELSE 0 END), 0) AS critical,
                       COALESCE(ROUND(AVG(CASE WHEN target > 0 THEN MIN(actual * 100.0 / target, 100) ELSE 0 END), 1), 0) AS average_progress
                FROM delivery_items
                """
            ).fetchone()
            mda_rows = connection.execute(
                """
                SELECT mda,
                       COUNT(*) AS initiatives,
                       ROUND(AVG(CASE WHEN target > 0 THEN MIN(actual * 100.0 / target, 100) ELSE 0 END), 1) AS performance,
                       SUM(CASE WHEN status IN ('at_risk', 'critical') THEN 1 ELSE 0 END) AS alerts
                FROM delivery_items
                GROUP BY mda
                ORDER BY performance DESC
                """
            ).fetchall()
        return {
            **dict(summary),
            "by_mda": [dict(row) for row in mda_rows],
        }

    def create_conversation(self, title: str, mode: str = "general", conversation_id: str | None = None) -> dict[str, Any]:
        now = utc_now()
        record = {
            "id": conversation_id or str(uuid.uuid4()),
            "title": title[:100],
            "mode": mode,
            "created_at": now,
            "updated_at": now,
        }
        with self._write_lock, self.connection() as connection:
            connection.execute(
                "INSERT INTO conversations (id, title, mode, created_at, updated_at) VALUES (:id, :title, :mode, :created_at, :updated_at)",
                record,
            )
        return record

    def get_conversation(self, conversation_id: str) -> dict[str, Any] | None:
        with self.connection() as connection:
            row = connection.execute("SELECT * FROM conversations WHERE id = ?", (conversation_id,)).fetchone()
        return self._row(row)

    def list_conversations(self, limit: int = 30) -> list[dict[str, Any]]:
        with self.connection() as connection:
            rows = connection.execute(
                """
                SELECT c.*, COUNT(m.id) AS message_count
                FROM conversations c
                LEFT JOIN messages m ON m.conversation_id = c.id
                GROUP BY c.id
                ORDER BY c.updated_at DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
        return [dict(row) for row in rows]

    def add_message(
        self,
        conversation_id: str,
        role: str,
        content: str,
        sources: list[dict[str, Any]] | None = None,
        trace: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        record = {
            "id": str(uuid.uuid4()),
            "conversation_id": conversation_id,
            "role": role,
            "content": content,
            "sources_json": json.dumps(sources or [], ensure_ascii=False),
            "trace_json": json.dumps(trace or [], ensure_ascii=False),
            "created_at": utc_now(),
        }
        with self._write_lock, self.connection() as connection:
            connection.execute(
                """
                INSERT INTO messages (id, conversation_id, role, content, sources_json, trace_json, created_at)
                VALUES (:id, :conversation_id, :role, :content, :sources_json, :trace_json, :created_at)
                """,
                record,
            )
            connection.execute(
                "UPDATE conversations SET updated_at = ? WHERE id = ?",
                (record["created_at"], conversation_id),
            )
        return record

    def list_messages(self, conversation_id: str, limit: int = 100) -> list[dict[str, Any]]:
        with self.connection() as connection:
            rows = connection.execute(
                "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC LIMIT ?",
                (conversation_id, limit),
            ).fetchall()
        messages = []
        for row in rows:
            item = dict(row)
            item["sources"] = json.loads(item.pop("sources_json", "[]"))
            item["trace"] = json.loads(item.pop("trace_json", "[]"))
            messages.append(item)
        return messages
