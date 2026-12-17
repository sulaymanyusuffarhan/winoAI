from __future__ import annotations

import re
from dataclasses import dataclass

import numpy as np

from .document_parser import ParsedDocument, TextBlock
from .embeddings import EmbeddingService


@dataclass
class SemanticChunk:
    text: str
    vector: list[float]
    page: int | None
    section: str
    chunk_index: int
    embedding_model: str
    used_fallback: bool


class SemanticChunker:
    """Splits documents at semantic changes rather than fixed character offsets."""

    def __init__(
        self,
        embeddings: EmbeddingService,
        *,
        min_chars: int = 280,
        target_chars: int = 850,
        max_chars: int = 1500,
        breakpoint_percentile: float = 72.0,
    ):
        self.embeddings = embeddings
        self.min_chars = min_chars
        self.target_chars = target_chars
        self.max_chars = max_chars
        self.breakpoint_percentile = breakpoint_percentile

    @staticmethod
    def _split_oversized(text: str, max_chars: int) -> list[str]:
        if len(text) <= max_chars:
            return [text]
        words = text.split()
        pieces: list[str] = []
        current: list[str] = []
        length = 0
        for word in words:
            if current and length + len(word) + 1 > max_chars:
                pieces.append(" ".join(current))
                current = []
                length = 0
            current.append(word)
            length += len(word) + 1
        if current:
            pieces.append(" ".join(current))
        return pieces

    def _sentences(self, block: TextBlock) -> list[str]:
        text = block.text.strip()
        # Preserve bullets and table rows as coherent semantic units.
        raw_parts = re.split(r"(?<=[.!?])\s+(?=[A-ZÀ-ÖØ-Þ0-9])|\n(?=\s*(?:[-•*]|\d+[.)]|[A-Z]))", text)
        sentences: list[str] = []
        pending = ""
        for part in raw_parts:
            cleaned = re.sub(r"\s+", " ", part).strip()
            if not cleaned:
                continue
            for piece in self._split_oversized(cleaned, self.max_chars):
                # Very short fragments are attached to the next/previous sentence.
                if len(piece) < 55:
                    pending = f"{pending} {piece}".strip()
                else:
                    if pending:
                        piece = f"{pending} {piece}"
                        pending = ""
                    sentences.append(piece)
        if pending:
            if sentences:
                sentences[-1] = f"{sentences[-1]} {pending}"
            else:
                sentences.append(pending)
        return sentences

    @staticmethod
    def _average(vectors: list[list[float]]) -> list[float]:
        if not vectors:
            return []
        matrix = np.asarray(vectors, dtype=np.float32)
        vector = matrix.mean(axis=0)
        norm = float(np.linalg.norm(vector))
        if norm:
            vector /= norm
        return vector.tolist()

    def chunk(self, parsed: ParsedDocument) -> list[SemanticChunk]:
        chunks: list[SemanticChunk] = []
        chunk_index = 0
        for block in parsed.blocks:
            sentences = self._sentences(block)
            if not sentences:
                continue
            embedded = self.embeddings.embed(sentences)
            vectors = embedded.vectors
            similarities = [
                self.embeddings.similarity(vectors[index], vectors[index + 1])
                for index in range(len(vectors) - 1)
            ]
            distances = [1.0 - value for value in similarities]
            threshold = (
                float(np.percentile(distances, self.breakpoint_percentile))
                if len(distances) >= 2
                else 1.0
            )

            start = 0
            current_length = 0
            for index, sentence in enumerate(sentences):
                current_length += len(sentence) + 1
                is_last = index == len(sentences) - 1
                semantic_break = (
                    not is_last
                    and current_length >= self.min_chars
                    and distances[index] >= threshold
                )
                target_break = current_length >= self.target_chars and (
                    is_last or distances[index] >= max(0.18, threshold * 0.72)
                )
                hard_break = current_length >= self.max_chars
                if not (is_last or semantic_break or target_break or hard_break):
                    continue

                end = index + 1
                text = " ".join(sentences[start:end]).strip()
                if text:
                    chunks.append(
                        SemanticChunk(
                            text=text,
                            vector=self._average(vectors[start:end]),
                            page=block.page,
                            section=block.section or block.sheet,
                            chunk_index=chunk_index,
                            embedding_model=embedded.model,
                            used_fallback=embedded.is_fallback,
                        )
                    )
                    chunk_index += 1

                # A one-sentence overlap retains context across semantic boundaries.
                overlap = 1 if end - start > 1 else 0
                start = max(end - overlap, start + 1)
                current_length = sum(len(value) + 1 for value in sentences[start : index + 1])

        return chunks
