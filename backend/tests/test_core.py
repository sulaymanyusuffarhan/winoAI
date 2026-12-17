from __future__ import annotations

from pathlib import Path

from backend.app.config import Settings
from backend.app.database import Database
from backend.app.services.document_parser import DocumentParser, ParsedDocument, TextBlock
from backend.app.services.embeddings import EmbeddingService
from backend.app.services.ingestion import IngestionService
from backend.app.services.rag_agent import AgenticRAG
from backend.app.services.semantic_chunker import SemanticChunker
from pydantic import ValidationError

from backend.app.schemas import SettingsUpdate
from backend.app.services.vector_store import VectorStore


def test_settings_reject_non_local_model_endpoints():
    try:
        SettingsUpdate(
            lm_studio_url="https://api.example.com/v1",
            chat_model="",
            embedding_model="",
        )
    except ValidationError:
        pass
    else:
        raise AssertionError("A cloud model endpoint must not be accepted")

    local = SettingsUpdate(
        lm_studio_url="http://127.0.0.1:1234/v1/",
        chat_model="local-chat",
        embedding_model="local-embedding",
    )
    assert local.lm_studio_url == "http://127.0.0.1:1234/v1"


class OfflineLM:
    def embed(self, texts):
        raise ConnectionError("offline in test")

    def json_chat(self, *args, **kwargs):
        raise ConnectionError("offline in test")

    def chat(self, *args, **kwargs):
        raise ConnectionError("offline in test")


def test_delivery_csv_parser_extracts_structured_metrics(tmp_path: Path):
    source = Path("samples/delivery_metrics_sample.csv")
    copy = tmp_path / source.name
    copy.write_bytes(source.read_bytes())

    parsed = DocumentParser().parse(copy)

    assert parsed.page_count == 1
    assert len(parsed.delivery_items) == 8
    assert parsed.delivery_items[0]["mda"] == "Wizara ya Afya"
    assert parsed.delivery_items[0]["target"] == 90
    assert parsed.delivery_items[-1]["status"] == "on_track"


def test_fallback_embeddings_are_deterministic_and_normalised():
    service = EmbeddingService(OfflineLM())  # type: ignore[arg-type]

    first = service.embed(["utekelezaji wa sera ya afya"])
    second = service.embed(["utekelezaji wa sera ya afya"])

    assert first.is_fallback is True
    assert len(first.vectors[0]) == 384
    assert first.vectors[0] == second.vectors[0]
    norm = sum(value * value for value in first.vectors[0]) ** 0.5
    assert 0.999 < norm < 1.001


def test_semantic_chunker_preserves_metadata():
    service = EmbeddingService(OfflineLM())  # type: ignore[arg-type]
    chunker = SemanticChunker(service, min_chars=80, target_chars=150, max_chars=260)
    parsed = ParsedDocument(
        blocks=[
            TextBlock(
                text=(
                    "Lengo la sera ni kuboresha huduma za afya vijijini. "
                    "Vituo vinahitaji dawa na watumishi wenye ujuzi. "
                    "Utekelezaji utapimwa kila robo mwaka. "
                    "Hatari kuu ni ucheleweshaji wa fedha na taarifa pungufu. "
                    "Wizara itatoa taarifa ya maendeleo kwa uongozi."
                ),
                page=4,
                section="Utekelezaji",
            )
        ],
        page_count=4,
    )

    chunks = chunker.chunk(parsed)

    assert chunks
    assert all(chunk.page == 4 for chunk in chunks)
    assert all(chunk.section == "Utekelezaji" for chunk in chunks)
    assert all(chunk.used_fallback for chunk in chunks)


def test_offline_agent_indexes_retrieves_and_cites(tmp_path: Path):
    settings = Settings(data_dir=tmp_path, max_retrieval_attempts=2)
    settings.ensure_directories()
    database = Database(settings.database_path)
    local_ai = OfflineLM()
    embeddings = EmbeddingService(local_ai)  # type: ignore[arg-type]
    vectors = VectorStore(settings.vector_path)
    chunker = SemanticChunker(embeddings)
    ingestion = IngestionService(settings, database, DocumentParser(), chunker, vectors)

    sample = Path("samples/taarifa_ya_afya_sample.md")
    document = ingestion.ingest_bytes(
        sample.name,
        sample.read_bytes(),
        ministry="Wizara ya Afya",
        classification="Mfano",
        is_sample=True,
    )
    agent = AgenticRAG(settings, database, local_ai, embeddings, vectors)  # type: ignore[arg-type]
    result = agent.run(
        question="Kwa nini upatikanaji wa dawa uko hatarini?",
        conversation_id=None,
        mode="delivery",
    )

    assert document["status"] == "ready"
    assert document["chunk_count"] > 0
    assert result["sources"]
    assert "[1]" in result["answer"]
    assert result["used_local_fallback"] is True
    assert {step["step"] for step in result["trace"]} >= {"plan", "retrieve", "grade", "answer"}
    vectors.close()
