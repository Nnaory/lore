"""Halloween-only worlds: the genre choice is gone, old clients and saved projects still work.

Why: players no longer pick a genre and every world is Halloween-themed. During a rolling deploy
an older client may still send `genre` (analyze-material) or `options.genre` (plan-campaign), and
saved projects carry an old `campaign.genre` that comes back to generate-story and ask. These
tests pin the compatibility rules: a missing genre is valid, a legacy genre is accepted and
ignored (identical result), the planner always writes "halloween", and the prompts carry the
Halloween direction without ever naming an old genre. Fake Gemini only, no DB, no network.
"""

from __future__ import annotations

import copy
from typing import Any

import httpx2
import pytest
from fastapi.testclient import TestClient

from app.ai.campaign_templates import THEME_BRIEF, THEME_ID
from app.ai.chunking import MAX_CHUNK_CHARS
from app.ai.contracts.ask import AskQuestionRequest
from app.ai.contracts.campaign import CampaignBlueprint
from app.ai.contracts.requests import (
    AnalyzeMaterialRequest,
    GenerateStoryRequest,
    PlanCampaignRequest,
)
from app.ai.prompts.ask_question import (
    build_ask_prompt,
    build_ask_system_prompt,
    resolve_speaker,
)
from app.ai.prompts.campaign_planner import build_campaign_prompt
from app.ai.prompts.story_generator import build_story_prompt
from app.ai.story_generator_engine import StoryEngineSuccess, build_story_blueprint
from tests.ai_support import ENDPOINT as ANALYZE
from tests.ai_support import build_app, gemini_reply, load_fixture
from tests.test_ai_ask_question import sample_request as ask_sample_request

PLAN = "/api/v1/ai/plan-campaign"
STORY = "/api/v1/ai/generate-story"
ANALYZE_REQUEST = load_fixture("analyze-material.request.json")
ANALYZE_OUTPUT = load_fixture("analyze-material.gemini-output.json")
PLAN_REQUEST = load_fixture("plan-campaign.request.json")
PLAN_CREATIVE = load_fixture("plan-campaign.gemini-output.json")
STORY_REQUEST = load_fixture("generate-story.request.json")
OLD_LABELS = ("ancient realms, fading magic", "non-fiction / modern day", "Genre:", "Genre hint")
LEGACY_GENRES = [
    "fantasy",
    "modern",
    "science_fiction",
    "mystery",
    "historical",
    "survival",
    "horror",
    "custom",
]


def _plan(monkeypatch: pytest.MonkeyPatch, body: dict[str, Any]) -> tuple[httpx2.Response, str]:
    app, gemini, *_ = build_app(monkeypatch, lambda _r: gemini_reply(PLAN_CREATIVE))
    response = TestClient(app).post(PLAN, json=body)
    return response, gemini.sent_json()["contents"][0]["parts"][0]["text"]


def _with_genre(genre: object) -> dict[str, Any]:
    body = copy.deepcopy(PLAN_REQUEST)
    body["options"]["genre"] = genre
    return body


# --- (a) no genre is valid ---------------------------------------------------------------------


def test_plan_campaign_request_without_genre_is_valid(monkeypatch: pytest.MonkeyPatch) -> None:
    assert "genre" not in PLAN_REQUEST["options"]
    assert PlanCampaignRequest.model_validate(PLAN_REQUEST)
    response, _ = _plan(monkeypatch, PLAN_REQUEST)
    assert response.status_code == 200
    assert response.json()["data"]["blueprint"]["genre"] == "halloween"


def test_plan_campaign_request_without_any_options_field_is_still_required() -> None:
    body = {k: v for k, v in PLAN_REQUEST.items() if k != "options"}
    with pytest.raises(ValueError, match="options"):
        PlanCampaignRequest.model_validate(body)
    assert PlanCampaignRequest.model_validate({**body, "options": {}})


def test_analyze_request_without_genre_is_valid(monkeypatch: pytest.MonkeyPatch) -> None:
    body = {k: v for k, v in ANALYZE_REQUEST.items() if k != "genre"}
    assert AnalyzeMaterialRequest.model_validate(body)
    app, *_ = build_app(monkeypatch, lambda _r: gemini_reply(ANALYZE_OUTPUT))
    assert TestClient(app).post(ANALYZE, json=body).status_code == 200


# --- (b) legacy genre is accepted and ignored -----------------------------------------------------


@pytest.mark.parametrize("genre", LEGACY_GENRES)
def test_plan_campaign_ignores_a_legacy_genre(monkeypatch: pytest.MonkeyPatch, genre: str) -> None:
    baseline, baseline_prompt = _plan(monkeypatch, PLAN_REQUEST)
    legacy, legacy_prompt = _plan(monkeypatch, _with_genre(genre))
    assert legacy.status_code == 200
    assert legacy.json()["data"]["blueprint"] == baseline.json()["data"]["blueprint"]
    assert legacy_prompt == baseline_prompt


def test_analyze_material_ignores_a_legacy_genre(monkeypatch: pytest.MonkeyPatch) -> None:
    assert ANALYZE_REQUEST["genre"] == "fantasy"
    with_genre = copy.deepcopy(ANALYZE_REQUEST)
    without = {k: v for k, v in ANALYZE_REQUEST.items() if k != "genre"}
    results = []
    for body in (with_genre, without):
        app, gemini, *_ = build_app(monkeypatch, lambda _r: gemini_reply(ANALYZE_OUTPUT))
        response = TestClient(app).post(ANALYZE, json=body)
        assert response.status_code == 200
        results.append((response.json()["data"]["blueprint"], gemini.sent_json()))
    assert results[0] == results[1]


# --- (c) the planner always writes halloween ------------------------------------------------------


def test_planned_blueprint_is_always_halloween_and_valid(monkeypatch: pytest.MonkeyPatch) -> None:
    for body in (PLAN_REQUEST, _with_genre("horror")):
        response, _ = _plan(monkeypatch, body)
        blueprint = response.json()["data"]["blueprint"]
        assert blueprint["genre"] == THEME_ID == "halloween"
        assert CampaignBlueprint.model_validate(blueprint).genre == "halloween"


def test_planner_prompt_names_halloween_and_no_old_genre(monkeypatch: pytest.MonkeyPatch) -> None:
    _, prompt = _plan(monkeypatch, _with_genre("science_fiction"))
    assert "Halloween" in prompt
    assert THEME_BRIEF in prompt
    for label in OLD_LABELS:
        assert label not in prompt
    for rule in ("no gore", "student", "original (no existing franchises)", "academically correct"):
        assert rule in prompt or rule in THEME_BRIEF


def test_planner_prompt_keeps_the_fixed_cast_rule() -> None:
    request = PlanCampaignRequest.model_validate(PLAN_REQUEST)
    from tests.test_ai_campaign_planner import M1, plan

    prompt = build_campaign_prompt(plan([M1]).blueprint, request)
    assert "Characters: exactly 5, the fixed cast" in prompt


# --- (d) legacy campaigns still pass generate-story and ask ---------------------------------------


@pytest.mark.parametrize("genre", ["halloween", *LEGACY_GENRES])
def test_story_request_accepts_every_stored_campaign_genre(genre: str) -> None:
    body = copy.deepcopy(STORY_REQUEST)
    body["campaign"]["genre"] = genre
    assert GenerateStoryRequest.model_validate(body).campaign.genre == genre


def test_story_request_still_rejects_an_unknown_campaign_genre() -> None:
    body = copy.deepcopy(STORY_REQUEST)
    body["campaign"]["genre"] = "romance"
    with pytest.raises(ValueError, match="genre"):
        GenerateStoryRequest.model_validate(body)


def test_generate_story_endpoint_accepts_a_legacy_fantasy_campaign(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    assert STORY_REQUEST["campaign"]["genre"] == "fantasy"
    content = load_fixture("generate-story.gemini-output.json")
    app, *_ = build_app(monkeypatch, lambda _r: gemini_reply(content))
    response = TestClient(app).post(STORY, json=STORY_REQUEST)
    assert response.status_code == 200
    assert response.json() == load_fixture("generate-story.success.json")


def test_generate_story_endpoint_accepts_a_halloween_campaign(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    body = copy.deepcopy(STORY_REQUEST)
    body["campaign"]["genre"] = "halloween"
    content = load_fixture("generate-story.gemini-output.json")
    app, *_ = build_app(monkeypatch, lambda _r: gemini_reply(content))
    response = TestClient(app).post(STORY, json=body)
    assert response.status_code == 200
    assert response.json() == load_fixture("generate-story.success.json")


# --- (e) the story prompt carries the Halloween direction ----------------------------------------


@pytest.mark.parametrize("genre", ["halloween", "fantasy", "science_fiction"])
def test_story_prompt_has_the_halloween_direction_for_any_stored_genre(genre: str) -> None:
    body = copy.deepcopy(STORY_REQUEST)
    body["campaign"]["genre"] = genre
    request = GenerateStoryRequest.model_validate(body)
    engine = build_story_blueprint(request)
    assert isinstance(engine, StoryEngineSuccess)
    prompt = build_story_prompt(request, engine.blueprint)
    assert f"Theme: {THEME_BRIEF}" in prompt
    assert "Halloween" in prompt
    assert "no gore" in prompt
    assert "never hidden behind the theme" in prompt
    assert "Genre:" not in prompt
    # The stored genre value never reaches the prompt: any genre gives the same text.
    other = copy.deepcopy(body)
    other["campaign"]["genre"] = "mystery"
    other_request = GenerateStoryRequest.model_validate(other)
    assert build_story_prompt(other_request, engine.blueprint) == prompt
    # Length limits for dialogue-box text are unchanged by the theme.
    assert f"{MAX_CHUNK_CHARS}" in prompt


def test_theme_brief_is_one_short_student_safe_paragraph() -> None:
    assert "\n" not in THEME_BRIEF
    assert len(THEME_BRIEF) < 700
    for word in ("jack-o'-lanterns", "friendly ghosts", "no gore", "safe for students"):
        assert word in THEME_BRIEF


# --- ask: in-character answers keep a light Halloween flavour -------------------------------------


def test_ask_prompts_drop_genre_and_add_a_light_halloween_hint() -> None:
    request = AskQuestionRequest.model_validate(ask_sample_request())
    speaker = resolve_speaker(request)
    system = build_ask_system_prompt(speaker)
    assert "light Halloween flavour" in system
    assert "never at the cost of clarity or accuracy" in system
    prompt = build_ask_prompt(request, speaker)
    assert '"genre"' not in prompt
    assert '"theme": "halloween"' in prompt
