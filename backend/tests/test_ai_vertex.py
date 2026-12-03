"""Tests for the Vertex AI provider (`AI_PROVIDER=vertex`): config, URL, auth and failure paths.

No real network and no real credentials: the token provider is injected, and the google-auth
layer is replaced by a fake credentials object.
"""

from __future__ import annotations

import asyncio
import base64
import json
import threading
import time
from collections.abc import Callable
from typing import Any

import httpx2
import pytest

from app.ai import gemini_client
from app.ai.gemini_client import (
    GeminiFailure,
    GeminiOk,
    GeminiRequest,
    GeminiTextOk,
    TokenError,
    generate_json,
    generate_text,
)
from app.ai.settings import GeminiConfig, ai_provider_ready, gemini_config_from_env

TOKEN = "ya29.super-secret-access-token"
CREDENTIALS_B64 = base64.b64encode(b'{"private_key": "-----BEGIN PRIVATE KEY-----secret"}').decode()
REQUEST = GeminiRequest(system="sys", prompt="hello", max_output_tokens=100, temperature=0.5)


def vertex_config(**overrides: Any) -> GeminiConfig:
    values: dict[str, Any] = {
        "api_key": "",
        "models": ("m1", "m2"),
        "timeout_ms": 10_000,
        "attempts_per_model": 2,
        "backoff_ms": 1_000,
        "deadline_ms": 100_000,
        "provider": "vertex",
        "project": "filbert-test",
        "location": "global",
    }
    values.update(overrides)
    return GeminiConfig(**values)


def ok_body(text: str = '{"a": 1}') -> dict[str, Any]:
    return {
        "candidates": [{"content": {"parts": [{"text": text}]}, "finishReason": "STOP"}],
        "usageMetadata": {"promptTokenCount": 3, "candidatesTokenCount": 4, "totalTokenCount": 7},
    }


class Harness:
    def __init__(self, *responses: httpx2.Response) -> None:
        self.requests: list[httpx2.Request] = []
        self.sleeps: list[float] = []
        self.token_calls = 0
        self.now = 0.0
        items = list(responses)

        def handler(request: httpx2.Request) -> httpx2.Response:
            self.requests.append(request)
            return items.pop(0)

        self.transport = httpx2.MockTransport(handler)

    async def _sleep(self, seconds: float) -> None:
        self.sleeps.append(seconds)
        self.now += seconds

    async def token(self, _config: GeminiConfig) -> str:
        self.token_calls += 1
        return TOKEN

    def run_json(
        self,
        config: GeminiConfig | None = None,
        token_provider: Callable[[GeminiConfig], Any] | None = None,
    ) -> Any:
        async def go() -> Any:
            async with httpx2.AsyncClient(transport=self.transport) as client:
                return await generate_json(
                    REQUEST,
                    config or vertex_config(),
                    client=client,
                    sleep=self._sleep,
                    monotonic=lambda: self.now,
                    token_provider=token_provider or self.token,
                )

        return asyncio.run(go())


def reply(status: int, body: Any) -> httpx2.Response:
    return httpx2.Response(status, json=body)


# --- config ------------------------------------------------------------------------------------


def test_vertex_config_reads_project_location_models_and_credentials() -> None:
    config = gemini_config_from_env(
        {
            "AI_PROVIDER": "vertex",
            "GOOGLE_CLOUD_PROJECT": " filbert-test ",
            "GOOGLE_CLOUD_LOCATION": "asia-south1",
            "GOOGLE_SERVICE_ACCOUNT_JSON_B64": f" {CREDENTIALS_B64} ",
            "AI_MODEL": "gemini-3.5-flash-lite, gemini-3.1-flash-lite",
        }
    )

    assert config is not None
    assert (config.provider, config.project, config.location) == (
        "vertex",
        "filbert-test",
        "asia-south1",
    )
    assert config.credentials_b64 == CREDENTIALS_B64
    assert config.models == ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite")
    assert config.api_key == ""


def test_vertex_location_defaults_to_global_and_no_credentials_means_adc() -> None:
    config = gemini_config_from_env({"AI_PROVIDER": "vertex", "GOOGLE_CLOUD_PROJECT": "p"})

    assert config is not None
    assert config.location == "global"
    assert config.credentials_b64 == ""


def test_the_credentials_placeholder_means_not_configured_not_adc() -> None:
    env = {
        "AI_PROVIDER": "vertex",
        "GOOGLE_CLOUD_PROJECT": "p",
        "GOOGLE_SERVICE_ACCOUNT_JSON_B64": "__SET_ME__",
    }

    assert gemini_config_from_env(env) is None
    assert ai_provider_ready(env) is False


@pytest.mark.parametrize("project", [None, "", "   ", "__SET_ME__"])
def test_vertex_without_a_project_is_not_configured(project: str | None) -> None:
    env = {"AI_PROVIDER": "vertex", "GOOGLE_API_KEY": "AIza-real-key"}
    if project is not None:
        env["GOOGLE_CLOUD_PROJECT"] = project

    assert gemini_config_from_env(env) is None
    assert ai_provider_ready(env) is False


def test_ai_provider_ready_accepts_both_providers_and_nothing_else() -> None:
    assert ai_provider_ready({"AI_PROVIDER": "vertex", "GOOGLE_CLOUD_PROJECT": "p"}) is True
    assert ai_provider_ready({"AI_PROVIDER": "google", "GOOGLE_API_KEY": "k"}) is True
    assert ai_provider_ready({"AI_PROVIDER": "openai", "GOOGLE_CLOUD_PROJECT": "p"}) is False
    assert ai_provider_ready({"GOOGLE_CLOUD_PROJECT": "p"}) is False


def test_vertex_google_mode_ignores_the_vertex_variables() -> None:
    config = gemini_config_from_env(
        {"AI_PROVIDER": "google", "GOOGLE_API_KEY": "k", "GOOGLE_CLOUD_PROJECT": "p"}
    )

    assert config is not None
    assert config.provider == "google"


def test_credentials_are_hidden_from_repr() -> None:
    config = vertex_config(credentials_b64=CREDENTIALS_B64)

    assert CREDENTIALS_B64 not in repr(config)


# --- request -----------------------------------------------------------------------------------


def test_global_location_uses_the_bare_vertex_host_and_a_bearer_token() -> None:
    h = Harness(reply(200, ok_body()))

    result = h.run_json()

    assert isinstance(result, GeminiOk)
    assert result.json == {"a": 1}
    request = h.requests[0]
    assert str(request.url) == (
        "https://aiplatform.googleapis.com/v1/projects/filbert-test/locations/global"
        "/publishers/google/models/m1:generateContent"
    )
    assert request.headers["authorization"] == f"Bearer {TOKEN}"
    assert "x-goog-api-key" not in request.headers
    assert json.loads(request.content) == {
        "systemInstruction": {"parts": [{"text": "sys"}]},
        "contents": [{"role": "user", "parts": [{"text": "hello"}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "maxOutputTokens": 100,
            "temperature": 0.5,
        },
    }


def test_a_regional_location_uses_the_regional_host() -> None:
    h = Harness(reply(200, ok_body()))

    h.run_json(vertex_config(location="asia-south1"))

    assert str(h.requests[0].url) == (
        "https://asia-south1-aiplatform.googleapis.com/v1/projects/filbert-test"
        "/locations/asia-south1/publishers/google/models/m1:generateContent"
    )


def test_text_mode_works_through_vertex() -> None:
    h = Harness(reply(200, ok_body("hello there")))

    async def go() -> Any:
        async with httpx2.AsyncClient(transport=h.transport) as client:
            return await generate_text(
                REQUEST, vertex_config(), client=client, token_provider=h.token
            )

    result = asyncio.run(go())

    assert isinstance(result, GeminiTextOk)
    assert result.text == "hello there"
    assert h.requests[0].headers["authorization"] == f"Bearer {TOKEN}"


def test_the_token_provider_runs_for_every_attempt() -> None:
    h = Harness(reply(503, {"error": {"message": "busy"}}), reply(200, ok_body()))

    result = h.run_json()

    assert isinstance(result, GeminiOk)
    assert h.token_calls == 2


# --- failures ----------------------------------------------------------------------------------


def test_a_missing_model_moves_on_to_the_next_one() -> None:
    h = Harness(reply(404, {"error": {"message": "model not found"}}), reply(200, ok_body()))

    result = h.run_json()

    assert isinstance(result, GeminiOk)
    assert result.model == "m2"


def test_permission_denied_is_fatal_and_leaks_nothing() -> None:
    h = Harness(reply(403, {"error": {"message": "caller lacks permission"}}))

    result = h.run_json(vertex_config(credentials_b64=CREDENTIALS_B64))

    assert isinstance(result, GeminiFailure)
    assert result.code == "PROVIDER_UNAVAILABLE"
    assert len(h.requests) == 1
    assert TOKEN not in json.dumps(result.detail) + result.message
    assert CREDENTIALS_B64 not in json.dumps(result.detail) + result.message


def test_unusable_credentials_stop_before_any_request() -> None:
    h = Harness()

    async def bad_credentials(_config: GeminiConfig) -> str:
        raise TokenError(transient=False)

    result = h.run_json(token_provider=bad_credentials)

    assert isinstance(result, GeminiFailure)
    assert result.code == "PROVIDER_UNAVAILABLE"
    assert h.requests == []
    assert result.detail == [
        {
            "model": "m1",
            "reason": "Vertex AI credentials could not be used (check the service account)",
        }
    ]


def test_a_token_network_error_is_retried_then_reported() -> None:
    h = Harness()

    async def flaky(_config: GeminiConfig) -> str:
        raise TokenError(transient=True)

    result = h.run_json(token_provider=flaky)

    assert isinstance(result, GeminiFailure)
    assert h.requests == []
    assert [d["model"] for d in result.detail] == ["m1", "m1", "m2", "m2"]
    assert len(h.sleeps) == 2


# --- the default token provider ----------------------------------------------------------------


class FakeCredentials:
    def __init__(self) -> None:
        self.valid = False
        self.token: str | None = None
        self.refreshes = 0

    def refresh(self, _request: object) -> None:
        self.refreshes += 1
        self.valid = True
        self.token = TOKEN


def test_the_default_provider_refreshes_once_and_then_reuses_the_token(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake = FakeCredentials()
    monkeypatch.setattr(gemini_client, "_credentials_cache", {})
    monkeypatch.setattr(gemini_client, "_load_credentials", lambda _config: fake)
    config = vertex_config(credentials_b64=CREDENTIALS_B64)

    first = asyncio.run(gemini_client.default_token_provider(config))
    second = asyncio.run(gemini_client.default_token_provider(config))

    assert (first, second) == (TOKEN, TOKEN)
    assert fake.refreshes == 1


@pytest.mark.parametrize("credentials", ["not base64 !!", base64.b64encode(b"not json").decode()])
def test_bad_credentials_raise_a_token_error_without_quoting_them(
    monkeypatch: pytest.MonkeyPatch, credentials: str
) -> None:
    monkeypatch.setattr(gemini_client, "_credentials_cache", {})
    config = vertex_config(credentials_b64=credentials)

    with pytest.raises(TokenError) as raised:
        asyncio.run(gemini_client.default_token_provider(config))

    assert raised.value.transient is False
    assert credentials not in str(raised.value)
    assert raised.value.__cause__ is None
    assert raised.value.__suppress_context__ is True


def test_a_network_failure_while_refreshing_is_transient(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from google.auth.exceptions import TransportError

    class Offline(FakeCredentials):
        def refresh(self, _request: object) -> None:
            raise TransportError("connection reset by peer")

    monkeypatch.setattr(gemini_client, "_credentials_cache", {})
    monkeypatch.setattr(gemini_client, "_load_credentials", lambda _config: Offline())

    with pytest.raises(TokenError) as raised:
        asyncio.run(gemini_client.default_token_provider(vertex_config()))

    assert raised.value.transient is True


# --- review follow-ups -------------------------------------------------------------------------


def test_google_mode_never_asks_for_a_token() -> None:
    h = Harness(reply(200, ok_body()))

    async def explode(_config: GeminiConfig) -> str:
        raise AssertionError("the token provider must not run in google mode")

    config = GeminiConfig(api_key="AIza-key", models=("m1",), timeout_ms=10_000)

    result = h.run_json(config, token_provider=explode)

    assert isinstance(result, GeminiOk)
    assert h.requests[0].headers["x-goog-api-key"] == "AIza-key"
    assert "authorization" not in h.requests[0].headers


def test_a_401_drops_the_cached_token_and_is_retried_once_with_a_fresh_one(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    forgotten: list[GeminiConfig] = []
    monkeypatch.setattr(gemini_client, "_forget_credentials", forgotten.append)
    h = Harness(reply(401, {"error": {"message": "expired"}}), reply(200, ok_body()))

    result = h.run_json()

    assert isinstance(result, GeminiOk)
    assert len(forgotten) == 1
    assert h.token_calls == 2


def test_a_second_401_is_fatal() -> None:
    h = Harness(
        reply(401, {"error": {"message": "no"}}), reply(401, {"error": {"message": "still no"}})
    )

    result = h.run_json()

    assert isinstance(result, GeminiFailure)
    assert result.code == "PROVIDER_UNAVAILABLE"
    assert len(h.requests) == 2


def test_a_slow_token_provider_is_cut_off_by_the_attempt_timeout() -> None:
    h = Harness()

    async def stuck(_config: GeminiConfig) -> str:
        await asyncio.sleep(30)
        return TOKEN

    started = time.monotonic()
    result = h.run_json(vertex_config(timeout_ms=50), token_provider=stuck)

    assert time.monotonic() - started < 5
    assert isinstance(result, GeminiFailure)
    assert result.code == "TIMEOUT"
    assert h.requests == []
    assert [d["reason"] for d in result.detail] == ["timeout", "timeout"]


def test_an_expired_token_is_refreshed_again(monkeypatch: pytest.MonkeyPatch) -> None:
    fake = FakeCredentials()
    monkeypatch.setattr(gemini_client, "_credentials_cache", {})
    monkeypatch.setattr(gemini_client, "_load_credentials", lambda _config: fake)
    config = vertex_config(credentials_b64=CREDENTIALS_B64)

    asyncio.run(gemini_client.default_token_provider(config))
    fake.valid = False
    asyncio.run(gemini_client.default_token_provider(config))

    assert fake.refreshes == 2


def test_a_valid_cached_token_is_served_without_a_thread(monkeypatch: pytest.MonkeyPatch) -> None:
    fake = FakeCredentials()
    monkeypatch.setattr(gemini_client, "_credentials_cache", {})
    monkeypatch.setattr(gemini_client, "_load_credentials", lambda _config: fake)
    config = vertex_config(credentials_b64=CREDENTIALS_B64)
    asyncio.run(gemini_client.default_token_provider(config))

    def no_thread(*_args: Any) -> Any:
        raise AssertionError("a valid cached token must not use a worker thread")

    monkeypatch.setattr(asyncio, "to_thread", no_thread)

    assert asyncio.run(gemini_client.default_token_provider(config)) == TOKEN


@pytest.mark.parametrize("retryable", [True, False])
def test_refresh_errors_are_transient_only_when_google_says_retryable(
    monkeypatch: pytest.MonkeyPatch, retryable: bool
) -> None:
    from google.auth.exceptions import RefreshError

    class Failing(FakeCredentials):
        def refresh(self, _request: object) -> None:
            raise RefreshError("invalid_grant: secret detail", retryable=retryable)

    monkeypatch.setattr(gemini_client, "_credentials_cache", {})
    monkeypatch.setattr(gemini_client, "_load_credentials", lambda _config: Failing())

    with pytest.raises(TokenError) as raised:
        asyncio.run(gemini_client.default_token_provider(vertex_config()))

    assert raised.value.transient is retryable
    assert "secret detail" not in str(raised.value)


def test_a_failed_load_is_not_cached(monkeypatch: pytest.MonkeyPatch) -> None:
    good = FakeCredentials()
    attempts = iter([ValueError("broken key"), good])

    def loader(_config: GeminiConfig) -> Any:
        item = next(attempts)
        if isinstance(item, Exception):
            raise item
        return item

    monkeypatch.setattr(gemini_client, "_credentials_cache", {})
    monkeypatch.setattr(gemini_client, "_load_credentials", loader)
    config = vertex_config(credentials_b64=CREDENTIALS_B64)

    with pytest.raises(TokenError):
        asyncio.run(gemini_client.default_token_provider(config))

    assert asyncio.run(gemini_client.default_token_provider(config)) == TOKEN


def test_concurrent_requests_refresh_only_once(monkeypatch: pytest.MonkeyPatch) -> None:
    class Slow(FakeCredentials):
        def refresh(self, _request: object) -> None:
            time.sleep(0.2)
            super().refresh(_request)

    fake = Slow()
    monkeypatch.setattr(gemini_client, "_credentials_cache", {})
    monkeypatch.setattr(gemini_client, "_load_credentials", lambda _config: fake)
    config = vertex_config(credentials_b64=CREDENTIALS_B64)
    tokens: list[str] = []
    threads = [
        threading.Thread(target=lambda: tokens.append(gemini_client._blocking_token(config)))
        for _ in range(5)
    ]

    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    assert tokens == [TOKEN] * 5
    assert fake.refreshes == 1


def test_a_real_service_account_key_is_loaded_with_the_cloud_platform_scope() -> None:
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import rsa

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pem = key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode()
    info = {
        "type": "service_account",
        "project_id": "filbert-test",
        "private_key_id": "abc",
        "private_key": pem,
        "client_email": "lore-api@filbert-test.iam.gserviceaccount.com",
        "token_uri": "https://oauth2.googleapis.com/token",
    }
    encoded = base64.b64encode(json.dumps(info).encode()).decode()

    credentials = gemini_client._load_credentials(vertex_config(credentials_b64=encoded))

    assert credentials.service_account_email == "lore-api@filbert-test.iam.gserviceaccount.com"
    assert list(credentials.scopes) == [gemini_client.VERTEX_SCOPE]


def test_without_credentials_the_adc_path_is_used_and_cached(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import google.auth

    fake = FakeCredentials()
    calls: list[Any] = []

    def fake_default(**kwargs: Any) -> tuple[FakeCredentials, str]:
        calls.append(kwargs)
        return fake, "filbert-test"

    monkeypatch.setattr(google.auth, "default", fake_default)
    monkeypatch.setattr(gemini_client, "_credentials_cache", {})
    config = vertex_config()

    asyncio.run(gemini_client.default_token_provider(config))
    asyncio.run(gemini_client.default_token_provider(config))

    assert calls == [{"scopes": [gemini_client.VERTEX_SCOPE]}]
    assert fake.refreshes == 1


@pytest.mark.parametrize("project", ["__SET_ME__", "My Project", "p/../x", "UPPER", "a b", "-lead"])
def test_a_malformed_project_id_is_not_configured(project: str) -> None:
    env = {"AI_PROVIDER": "vertex", "GOOGLE_CLOUD_PROJECT": project}

    assert gemini_config_from_env(env) is None


@pytest.mark.parametrize("location", ["evil.com/x", "asia south1", "ASIA", "a:b", "x@y"])
def test_a_malformed_location_is_not_configured(location: str) -> None:
    env = {
        "AI_PROVIDER": "vertex",
        "GOOGLE_CLOUD_PROJECT": "p-1",
        "GOOGLE_CLOUD_LOCATION": location,
    }

    assert gemini_config_from_env(env) is None


@pytest.mark.parametrize("project", ["filbert-test", "lore-vertex-1234", "example.com:my-proj"])
def test_real_project_id_shapes_are_accepted(project: str) -> None:
    assert gemini_config_from_env({"AI_PROVIDER": "vertex", "GOOGLE_CLOUD_PROJECT": project})
