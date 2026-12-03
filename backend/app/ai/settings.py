"""Gemini configuration read from environment variables.

Why: a faithful port of `geminiConfigFromEnv` in
`frontend/src/lib/ai/providers/gemini-client.ts`, so the frontend and backend interpret the
same env (`GOOGLE_API_KEY`, `AI_MODEL`, `AI_TIMEOUT_MS`, `AI_DEADLINE_MS`) identically.
"""

from __future__ import annotations

import math
import os
import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Literal

DEFAULT_MODELS: tuple[str, ...] = ("gemini-3.5-flash-lite",)
DEFAULT_TIMEOUT_MS = 300_000
DEFAULT_DEADLINE_MS = 300_000

# Terraform creates GOOGLE_API_KEY in SSM with this value until the real key is set by hand
# (infra/ssm.tf). Treating it as "no key" reports PROVIDER_NOT_CONFIGURED instead of sending a
# bogus key to Google and failing every request with a 401.
PLACEHOLDER_KEY = "__SET_ME__"

DEFAULT_VERTEX_LOCATION = "global"

Provider = Literal["google", "vertex"]

# The project and location become part of the request URL and host name, so only the characters
# GCP itself allows are accepted; anything else is reported as "not configured".
_PROJECT_ID = re.compile(r"[a-z0-9][a-z0-9:.-]*")
_LOCATION = re.compile(r"[a-z0-9-]+")


@dataclass(frozen=True)
class GeminiConfig:
    """Settings for one Gemini client. Secrets are hidden from repr.

    `provider` "google" (AI Studio) authenticates with `api_key`. `provider` "vertex" (Vertex AI)
    ignores `api_key` (pass "") and uses `project` and `location`, plus a service account key
    in `credentials_b64` (base64 of the key JSON). Empty `credentials_b64` means Application
    Default Credentials, which is what local development uses.
    """

    api_key: str = field(repr=False)
    models: tuple[str, ...]
    timeout_ms: float
    attempts_per_model: int = 2
    backoff_ms: float = 1_000
    deadline_ms: float = DEFAULT_DEADLINE_MS
    provider: Provider = "google"
    project: str = ""
    location: str = DEFAULT_VERTEX_LOCATION
    credentials_b64: str = field(default="", repr=False)


def _parse_positive_ms(raw: str | None, fallback: float) -> float:
    """Return `raw` as a positive finite number, else `fallback`."""
    if raw is None or raw.strip() == "":
        return fallback
    try:
        parsed = float(raw)
    except ValueError:
        return fallback
    return parsed if math.isfinite(parsed) and parsed > 0 else fallback


def gemini_config_from_env(env: Mapping[str, str] | None = None) -> GeminiConfig | None:
    """Read config from env. Returns None when the selected provider is not configured.

    `AI_PROVIDER=vertex` needs `GOOGLE_CLOUD_PROJECT`; every other value reads the AI Studio key
    exactly as before.
    """
    source = os.environ if env is None else env
    models = tuple(m.strip() for m in source.get("AI_MODEL", "").split(",") if m.strip())
    timeout_ms = _parse_positive_ms(source.get("AI_TIMEOUT_MS"), DEFAULT_TIMEOUT_MS)
    deadline_ms = _parse_positive_ms(source.get("AI_DEADLINE_MS"), DEFAULT_DEADLINE_MS)

    if source.get("AI_PROVIDER") == "vertex":
        project = (source.get("GOOGLE_CLOUD_PROJECT") or "").strip()
        if not _PROJECT_ID.fullmatch(project):
            return None
        location = (source.get("GOOGLE_CLOUD_LOCATION") or "").strip() or DEFAULT_VERTEX_LOCATION
        if not _LOCATION.fullmatch(location):
            return None
        credentials = (source.get("GOOGLE_SERVICE_ACCOUNT_JSON_B64") or "").strip()
        # Terraform's placeholder means "not filled in yet" (infra/ssm.tf): report not
        # configured instead of falling back to ADC, which does not exist on the server. An empty
        # or unset variable still means ADC, which is what local development uses.
        if credentials == PLACEHOLDER_KEY:
            return None
        return GeminiConfig(
            api_key="",
            models=models or DEFAULT_MODELS,
            timeout_ms=timeout_ms,
            deadline_ms=deadline_ms,
            provider="vertex",
            project=project,
            location=location,
            credentials_b64=credentials,
        )

    # Strip surrounding whitespace: a key pasted with spaces or a CR (common with `set /p` on
    # Windows) is not a valid HTTP header value and would never reach Google.
    api_key = (source.get("GOOGLE_API_KEY") or source.get("GEMINI_API_KEY") or "").strip()
    if not api_key or api_key == PLACEHOLDER_KEY:
        return None
    return GeminiConfig(
        api_key=api_key,
        models=models or DEFAULT_MODELS,
        timeout_ms=timeout_ms,
        deadline_ms=deadline_ms,
    )


def ai_provider_ready(env: Mapping[str, str] | None = None) -> bool:
    """True when AI_PROVIDER is "google" or "vertex" and that provider is configured."""
    source = os.environ if env is None else env
    return source.get("AI_PROVIDER") in ("google", "vertex") and (
        gemini_config_from_env(source) is not None
    )


def animation_models_from_env(env: Mapping[str, str] | None = None) -> tuple[str, ...]:
    """Models for animation generation, tried in order.

    Uses `AI_ANIMATION_MODEL` (comma separated, entries trimmed, empty entries dropped). When
    that yields no entry it falls back to `AI_MODEL` with the same splitting, then to
    `DEFAULT_MODELS`. It reads models only; the key, timeouts and deadline still come from
    `gemini_config_from_env`.
    """
    source = os.environ if env is None else env

    def split(name: str) -> tuple[str, ...]:
        return tuple(m.strip() for m in source.get(name, "").split(",") if m.strip())

    return split("AI_ANIMATION_MODEL") or split("AI_MODEL") or DEFAULT_MODELS
