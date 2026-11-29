# ruff: noqa: E501
"""The Halloween world template and kaomoji expressions for the Campaign Planner.

Why: every LORE world is Halloween-themed now (players no longer pick a genre), so the planner
has ONE deterministic template. The planner keeps the campaign structure (IDs, order, outcomes)
in the app and uses this template as the base text. Gemini only rewrites the creative fields on
top; when it fails the template text is kept, so planning never fails because of the creative
step. `THEME_BRIEF` is the shared Halloween direction that the planner and story prompts quote.
The theme only frames the lesson: it never changes academic content. Long lines are expected.
"""

from __future__ import annotations

from dataclasses import dataclass

# The genre value written into every new campaign. Older saved projects carry other values
# (see `Genre` in contracts/campaign.py); those still validate but are never produced again.
THEME_ID = "halloween"

# Shared direction for the AI prompts. Plain English, one place, so planner and story agree.
THEME_BRIEF = (
    "Every world is Halloween-themed: pumpkins and jack-o'-lanterns, autumn nights, candlelight, "
    "mist, friendly ghosts, witches, bats, haunted houses, costumes and trick-or-treat. "
    "The setting itself may be fantasy or an ordinary place (a town, a school, a library, a house), "
    "but the mood, imagery and story are always Halloween. Keep it spooky-yet-friendly: no gore, "
    "no real-world horror, safe for students. The theme only frames the lesson and never changes "
    "or hides the academic content."
)


@dataclass(frozen=True)
class TemplateCharacter:
    character_id: str
    name: str
    role: str
    description: str


# Kit cast (docs/DESIGN-SYSTEM.md section 6). Order is fixed: eldric, mira, hazel, varr, nyx.
# Names and roles are what the frontend cast mapping relies on, so they must not change.
# Layer 3 (the story engine) only uses characters[0] (guide) and characters[1] (companion).
CAST_IDS: tuple[str, ...] = ("eldric", "mira", "hazel", "varr", "nyx")

EXTRA_CAST: tuple[TemplateCharacter, ...] = (
    TemplateCharacter(
        character_id="hazel",
        name="Hazel",
        role="Witch of the Ember Marsh",
        description="A practical experimenter who turns theory into experiments the player can try.",
    ),
    TemplateCharacter(
        character_id="varr",
        name="Varr",
        role="Warden of the Outer Gate",
        description="A stern examiner who tests understanding before letting the player pass.",
    ),
    TemplateCharacter(
        character_id="nyx",
        name="Nyx",
        role="The Hollow Voice",
        description="A rival voice that plants plausible misconceptions for the player to catch.",
    ),
)


@dataclass(frozen=True)
class WorldTemplate:
    tone: str
    setting: str
    premise: str
    main_conflict_template: str  # contains the "{topic}" placeholder
    world_rules: tuple[str, ...]
    characters: tuple[TemplateCharacter, ...]


BASE_EXPRESSIONS: dict[str, str] = {
    "neutral": "(-_-)",
    "worried": "(>_<)",
    "thinking": "(¬_¬)",
    "surprised": "(O_O)",
    "approving": "(^_^)",
    "stern": "(ಠ_ಠ)",
}

HALLOWEEN_TEMPLATE = WorldTemplate(
    tone="spooky-playful",
    setting="a town on Halloween night where the veil between worlds grows thin",
    premise="On Halloween night the lanterns are flickering and the old wards are slipping, and only those who truly understand the underlying principles can keep the town's candles lit.",
    main_conflict_template="The jack-o'-lanterns are going dark, and only knowledge of {topic} can relight them.",
    world_rules=(
        "The world follows consistent, learnable principles; understanding them is the only reliable path forward.",
        "Academic accuracy is never sacrificed for narrative flair.",
    ),
    characters=(
        TemplateCharacter(
            character_id="eldric",
            name="Eldric",
            role="Keeper of the Beacon",
            description="A patient lantern-keeper of the old knowledge who tests understanding rather than obedience.",
        ),
        TemplateCharacter(
            character_id="mira",
            name="Mira",
            role="Apprentice Cartographer",
            description="A curious young trick-or-treater with a hand-drawn map who voices the questions the player should be asking.",
        ),
        *EXTRA_CAST,
    ),
)
