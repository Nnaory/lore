/**
 * VoiceCouncil: the answers of a puzzle as a council of characters (desktop canvas)
 *
 * Why: instead of a row of plain answer buttons, each answer is a claim made by one of the story's
 * characters, drawn as a column with the character's ASCII bust, name, role, the claim and a
 * "Trust <name>" button; the question runs along the top. It fills the canvas frame when the
 * puzzle has no picture or animation of its own (a puzzle with a picture keeps the picture and gets
 * `ChoiceButton`s that name the speaker). Picking a voice only selects that answer, exactly like
 * clicking an answer button: the player still presses Submit, and right or wrong comes only from
 * the puzzle interaction (`validateMultipleChoice`). Test ids are the plain buttons' ids
 * (`puzzle-choices`, `choice-<id>`), so everything that clicks an answer works unchanged.
 *
 * Nothing is cut off and nothing moves on hover: the question wraps over as many lines as it
 * needs, and a claim fills the space between the name and the button, shrinking its type for long
 * text and scrolling inside its slot (keyboard focusable) when it is still longer.
 */

"use client";

import { useMemo } from "react";
import { AsciiArt } from "@/components/ascii/AsciiArt";
import { useBoardPixelRatio } from "@/components/stage/ScaledBoard";
import { renderBust } from "@/lib/ascii";
import { councilText, VOICE_NAME_CLASS, type CouncilLanguage, type Voice } from "@/lib/story/voice-council";

type VoiceCouncilProps = {
  question: string;
  voices: Voice[];
  language: CouncilLanguage;
  selectedChoiceId: string | null;
  /** True once the right answer was submitted: the voices lock. */
  locked: boolean;
  onSelect: (choiceId: string) => void;
  /** Short variant under a picture: smaller bust, tighter spacing. */
  compact?: boolean;
};

const BUST_FONT_PX = 4;
const BUST_FONT_PX_COMPACT = 2.5;

/** Longer claims get a smaller size so more of them fits without scrolling. */
function claimSizeClass(text: string, compact = false): string {
  if (compact) return text.length <= 70 ? "text-[11px] leading-[1.35]" : "text-[10px] leading-[1.3]";
  if (text.length <= 60) return "text-[13px] leading-[1.45]";
  if (text.length <= 120) return "text-[12px] leading-[1.4]";
  return "text-[11px] leading-[1.35]";
}

function VoiceColumn({
  voice,
  language,
  selected,
  locked,
  onSelect,
  compact,
}: {
  compact: boolean;
  voice: Voice;
  language: CouncilLanguage;
  selected: boolean;
  locked: boolean;
  onSelect: () => void;
}) {
  const layers = useMemo(() => renderBust(voice.castId, "calm"), [voice.castId]);
  const pixelRatio = useBoardPixelRatio();
  const text = councilText(language);
  if (compact) {
    // Beside a picture: one row per voice, top to bottom (bust, name and claim, button).
    return (
      <div
        className={`group/voice relative flex min-h-0 min-w-0 flex-1 items-center gap-2 px-2 py-1 ${
          selected ? "bg-smoke/60" : ""
        }`}
      >
        <div className="w-[44px] shrink-0">
          <AsciiArt layers={layers} fontPx={BUST_FONT_PX_COMPACT} pixelRatio={pixelRatio} label={voice.name} />
        </div>
        <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col justify-center gap-0.5">
          <p className="m-0 flex items-baseline gap-1.5 font-mono">
            <span className={`text-[11px] font-bold uppercase tracking-[0.1em] ${VOICE_NAME_CLASS[voice.castId]}`}>
              {voice.name}
            </span>
            <span className="truncate text-[10px] text-muted">{voice.role}</span>
          </p>
          <div
            tabIndex={0}
            role="group"
            aria-label={`${voice.name}: ${voice.text}`}
            data-testid={`voice-claim-${voice.choiceId}`}
            className="min-h-0 overflow-y-auto focus-visible:outline focus-visible:outline-1 focus-visible:outline-gold"
          >
            <p className={`m-0 break-words font-mono text-cream ${claimSizeClass(voice.text, true)}`}>
              {"\u201C"}{voice.text}{"\u201D"}
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid={`choice-${voice.choiceId}`}
          aria-pressed={selected}
          disabled={locked}
          title={voice.text}
          onClick={onSelect}
          className={`min-h-[44px] w-[100px] shrink-0 cursor-pointer whitespace-nowrap border-2 px-0.5 font-mono text-[10px] font-bold disabled:cursor-not-allowed ${
            selected ? "border-ember bg-ember text-ink" : "border-cream bg-transparent text-cream"
          }`}
        >
          {text.trust(voice.name)}
        </button>
      </div>
    );
  }
  return (
    <div
      className={`group/voice relative flex min-w-0 flex-1 flex-col items-center gap-2 px-3 py-3 ${
        selected ? "bg-smoke/60" : ""
      }`}
    >
      <AsciiArt layers={layers} fontPx={BUST_FONT_PX} pixelRatio={pixelRatio} label={voice.name} />
      <p className="m-0 flex max-w-full items-baseline gap-1.5 font-mono">
        <span className={`text-[12px] font-bold uppercase tracking-[0.12em] ${VOICE_NAME_CLASS[voice.castId]}`}>
          {voice.name}
        </span>
        <span className="truncate text-[11px] text-muted">{voice.role}</span>
      </p>
      {/* The claim takes all the room between the name and the button. Long claims get a smaller
          size and, if still too long, scroll inside the slot: always complete, never reflowed. */}
      <div
        tabIndex={0}
        role="group"
        aria-label={`${voice.name}: ${voice.text}`}
        data-testid={`voice-claim-${voice.choiceId}`}
        className="flex min-h-[60px] w-full flex-1 overflow-y-auto focus-visible:outline focus-visible:outline-1 focus-visible:outline-gold"
      >
        <p className={`m-auto w-full break-words text-center font-mono text-cream ${claimSizeClass(voice.text)}`}>
          {"\u201C"}{voice.text}{"\u201D"}
        </p>
      </div>
      <button
        type="button"
        data-testid={`choice-${voice.choiceId}`}
        aria-pressed={selected}
        disabled={locked}
        title={voice.text}
        onClick={onSelect}
        className={`mt-auto min-h-[44px] w-full cursor-pointer border-2 px-2 font-mono text-[12px] font-bold disabled:cursor-not-allowed ${
          selected ? "border-ember bg-ember text-ink" : "border-cream bg-transparent text-cream"
        }`}
      >
        {text.trust(voice.name)}
      </button>
    </div>
  );
}

export function VoiceCouncil({ question, voices, language, selectedChoiceId, locked, onSelect, compact = false }: VoiceCouncilProps) {
  const text = councilText(language);
  if (compact) {
    return (
      <div data-testid="voice-council" className="flex h-full min-h-0 w-full flex-col">
        <h3 className="sr-only">{question}</h3>
        <div className="flex items-center justify-between gap-2 px-3 py-1.5">
          <span className="font-mono text-[11px] tracking-[0.12em] text-gold">{text.title}</span>
          <span className="shrink-0 bg-ember px-2 py-1 font-mono text-[10px] font-bold tracking-[0.12em] text-ink">
            {text.pickOne}
          </span>
        </div>
        <div
          data-testid="puzzle-choices"
          role="group"
          aria-label="Answer choices"
          className="flex min-h-0 flex-1 flex-col divide-y divide-smoke border-t border-smoke"
        >
          {voices.map((voice) => (
            <VoiceColumn
              key={voice.choiceId}
              voice={voice}
              language={language}
              selected={selectedChoiceId === voice.choiceId}
              locked={locked}
              compact
              onSelect={() => onSelect(voice.choiceId)}
            />
          ))}
        </div>
      </div>
    );
  }
  return (
    <div data-testid="voice-council" className="absolute inset-0 flex flex-col">
      <div className="flex items-start justify-between gap-3 px-4 pt-2">
        <p className="m-0 min-w-0 break-words font-mono text-[11px] leading-[1.45] tracking-[0.12em] text-gold">
          {text.title} <span className="tracking-normal text-muted">/ {question}</span>
        </p>
        <span className="shrink-0 bg-ember px-2 py-1 font-mono text-[11px] font-bold tracking-[0.12em] text-ink">
          {text.pickOne}
        </span>
      </div>
      <div
        data-testid="puzzle-choices"
        role="group"
        aria-label="Answer choices"
        className="mt-2 flex min-h-0 flex-1 divide-x divide-smoke border-t border-smoke"
      >
        {voices.map((voice) => (
          <VoiceColumn
            key={voice.choiceId}
            voice={voice}
            language={language}
            selected={selectedChoiceId === voice.choiceId}
            locked={locked}
            compact={compact}
            onSelect={() => onSelect(voice.choiceId)}
          />
        ))}
      </div>
    </div>
  );
}


