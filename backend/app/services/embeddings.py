from __future__ import annotations

import hashlib
import math
import re
from dataclasses import dataclass

import numpy as np

from .lm_studio import LMStudioClient


@dataclass
class EmbeddingBatch:
    vectors: list[list[float]]
    model: str
    is_fallback: bool


class EmbeddingService:
    """Embeds locally through LM Studio, with a deterministic offline fallback.

    The fallback is signed feature hashing over words, bigrams and character
    n-grams. It keeps ingestion and lexical retrieval usable before an embedding
    model is loaded, without downloading anything or calling a cloud service.
    """

    fallback_dimension = 384

    _normalisations = {
        "utekelezaji": "delivery progress implementation",
        "sera": "policy strategy mpango",
        "wizara": "ministry mda taasisi",
        "maagizo": "directives actions decisions",
        "bajeti": "budget fedha matumizi",
        "afya": "health hospital dawa",
        "elimu": "education shule wanafunzi",
        "nishati": "energy umeme power",
        "kilimo": "agriculture mazao wakulima",
        "maendeleo": "development progress delivery",
        "hatari": "risk challenge delay",
        "lengo": "target objective indicator",
        "matokeo": "results outcomes impact",
    }

    def __init__(self, lm_studio: LMStudioClient):
        self.lm_studio = lm_studio

    @staticmethod
    def _normalise_vector(vector: list[float] | np.ndarray) -> list[float]:
        array = np.asarray(vector, dtype=np.float32)
        norm = float(np.linalg.norm(array))
        if norm > 0:
            array /= norm
        return array.tolist()

    @staticmethod
    def _index_and_sign(feature: str, dimension: int) -> tuple[int, float]:
        digest = hashlib.blake2b(feature.encode("utf-8"), digest_size=8).digest()
        number = int.from_bytes(digest, "little", signed=False)
        return number % dimension, 1.0 if (number >> 8) & 1 else -1.0

    def _fallback_vector(self, text: str) -> list[float]:
        lowered = text.lower()
        for source, expansion in self._normalisations.items():
            if source in lowered:
                lowered += f" {expansion}"

        words = re.findall(r"[a-zà-öø-ÿ0-9]+", lowered, flags=re.IGNORECASE)
        vector = np.zeros(self.fallback_dimension, dtype=np.float32)
        features: list[tuple[str, float]] = []

        for word in words:
            features.append((f"w:{word}", 1.5))
            padded = f"^{word}$"
            if len(word) >= 4:
                features.extend((f"c:{padded[i:i+3]}", 0.22) for i in range(len(padded) - 2))
        features.extend((f"b:{a}_{b}", 0.8) for a, b in zip(words, words[1:]))

        counts: dict[str, tuple[float, int]] = {}
        for feature, weight in features:
            old_weight, count = counts.get(feature, (weight, 0))
            counts[feature] = (old_weight, count + 1)
        for feature, (weight, count) in counts.items():
            index, sign = self._index_and_sign(feature, self.fallback_dimension)
            vector[index] += sign * weight * (1.0 + math.log(count))

        return self._normalise_vector(vector)

    def fallback_embed(self, texts: list[str]) -> EmbeddingBatch:
        """Create the dependency-free lexical vectors used as a durable backup index."""
        return EmbeddingBatch(
            [self._fallback_vector(text) for text in texts],
            "kioo-local-hash-v1",
            True,
        )

    def embed(self, texts: list[str], *, allow_fallback: bool = True) -> EmbeddingBatch:
        if not texts:
            return EmbeddingBatch([], "none", False)
        try:
            vectors, model = self.lm_studio.embed(texts)
            return EmbeddingBatch(
                [self._normalise_vector(vector) for vector in vectors],
                model or "lm-studio",
                False,
            )
        except Exception:
            if not allow_fallback:
                raise
            return self.fallback_embed(texts)

    def similarity(self, first: list[float], second: list[float]) -> float:
        a = np.asarray(first, dtype=np.float32)
        b = np.asarray(second, dtype=np.float32)
        if a.size != b.size or not a.size:
            return 0.0
        return float(np.dot(a, b))
