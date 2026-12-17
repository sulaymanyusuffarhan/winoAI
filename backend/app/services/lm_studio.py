from __future__ import annotations

import json
import re
import time
from dataclasses import dataclass
from typing import Any

import httpx

from ..config import Settings
from ..database import Database


@dataclass
class LocalAIStatus:
    connected: bool
    base_url: str
    models: list[str]
    chat_model: str
    embedding_model: str
    latency_ms: int | None = None
    message: str = ""


class LMStudioClient:
    """Minimal OpenAI-compatible client restricted to a local LM Studio URL."""

    def __init__(self, settings: Settings, database: Database):
        self.settings = settings
        self.database = database
        self._last_failure_at = 0.0
        self._failure_cooldown = 8.0

    @property
    def base_url(self) -> str:
        from urllib.parse import urlparse

        value = self.database.get_setting("lm_studio_url", self.settings.lm_studio_url).rstrip("/")
        parsed = urlparse(value)
        allowed_hosts = {"127.0.0.1", "localhost", "host.docker.internal", "::1"}
        if parsed.scheme not in {"http", "https"} or parsed.hostname not in allowed_hosts:
            # Ignore a corrupted database value or unsafe environment override.
            return "http://127.0.0.1:1234/v1"
        return value

    @property
    def chat_model(self) -> str:
        return self.database.get_setting("chat_model", self.settings.lm_studio_chat_model)

    @property
    def embedding_model(self) -> str:
        return self.database.get_setting("embedding_model", self.settings.lm_studio_embedding_model)

    def _client(self, timeout: float | None = None) -> httpx.Client:
        return httpx.Client(
            timeout=timeout or self.settings.request_timeout_seconds,
            trust_env=False,
            headers={"Content-Type": "application/json"},
        )

    def status(self, base_url: str | None = None) -> LocalAIStatus:
        url = (base_url or self.base_url).rstrip("/")
        started = time.perf_counter()
        try:
            with self._client(timeout=4.0) as client:
                response = client.get(f"{url}/models")
                response.raise_for_status()
                payload = response.json()
            models = [str(item.get("id", "")) for item in payload.get("data", []) if item.get("id")]
            latency = int((time.perf_counter() - started) * 1000)
            return LocalAIStatus(
                connected=True,
                base_url=url,
                models=models,
                chat_model=self.chat_model or (models[0] if models else ""),
                embedding_model=self.embedding_model,
                latency_ms=latency,
                message="LM Studio imeunganishwa kikamilifu.",
            )
        except Exception as exc:  # local service may simply be closed
            self._last_failure_at = time.monotonic()
            detail = str(exc).splitlines()[0][:160]
            return LocalAIStatus(
                connected=False,
                base_url=url,
                models=[],
                chat_model=self.chat_model,
                embedding_model=self.embedding_model,
                message=f"LM Studio haipatikani: {detail}",
            )

    def is_likely_available(self) -> bool:
        return time.monotonic() - self._last_failure_at > self._failure_cooldown

    def _resolve_model(self, preferred: str, models: list[str] | None = None) -> str:
        if preferred:
            return preferred
        if models is None:
            status = self.status()
            models = status.models
        if not models:
            raise ConnectionError("Hakuna model iliyopakiwa kwenye LM Studio.")
        return models[0]

    def embed(self, texts: list[str]) -> tuple[list[list[float]], str]:
        if not texts:
            return [], self.embedding_model
        if not self.is_likely_available():
            raise ConnectionError("LM Studio is temporarily unavailable")
        try:
            model = self._resolve_model(self.embedding_model)
            with self._client() as client:
                response = client.post(
                    f"{self.base_url}/embeddings",
                    json={"model": model, "input": texts},
                )
                response.raise_for_status()
                payload = response.json()
            ordered = sorted(payload.get("data", []), key=lambda item: item.get("index", 0))
            vectors = [item["embedding"] for item in ordered]
            if len(vectors) != len(texts):
                raise ValueError("LM Studio returned an incomplete embedding batch")
            return vectors, model
        except Exception:
            self._last_failure_at = time.monotonic()
            raise

    def chat(
        self,
        messages: list[dict[str, str]],
        *,
        temperature: float = 0.1,
        max_tokens: int = 1200,
        json_mode: bool = False,
    ) -> tuple[str, str]:
        if not self.is_likely_available():
            raise ConnectionError("LM Studio is temporarily unavailable")
        try:
            model = self._resolve_model(self.chat_model)
            body: dict[str, Any] = {
                "model": model,
                "messages": messages,
                "temperature": temperature,
                "max_tokens": max_tokens,
                "stream": False,
            }
            if json_mode:
                body["response_format"] = {"type": "json_object"}
            with self._client() as client:
                response = client.post(f"{self.base_url}/chat/completions", json=body)
                # Some local models do not support response_format. Retry without it.
                if response.status_code >= 400 and json_mode:
                    body.pop("response_format", None)
                    response = client.post(f"{self.base_url}/chat/completions", json=body)
                response.raise_for_status()
                payload = response.json()
            content = payload["choices"][0]["message"].get("content", "").strip()
            return content, model
        except Exception:
            self._last_failure_at = time.monotonic()
            raise

    def json_chat(
        self,
        messages: list[dict[str, str]],
        *,
        default: dict[str, Any],
        max_tokens: int = 500,
    ) -> tuple[dict[str, Any], str]:
        content, model = self.chat(messages, temperature=0.0, max_tokens=max_tokens, json_mode=True)
        try:
            return json.loads(content), model
        except json.JSONDecodeError:
            match = re.search(r"\{.*\}", content, flags=re.DOTALL)
            if not match:
                return default, model
            try:
                return json.loads(match.group(0)), model
            except json.JSONDecodeError:
                return default, model
