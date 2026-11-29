/**
 * SettingsDialog: the "SETTINGS" modal with the music and sound-effects switches and, on the
 * Stage only, one optional exit button.
 *
 * Why: sound controls must not sit in the main screens (Stage HUD, Home, world building), so they
 * live behind one gear button. The dialog reuses the Kit `Modal` (focus moves in, Tab is trapped,
 * Escape and a click on the scrim close it, focus returns to the gear), so the pattern matches the
 * chat log and the exit confirmation. State comes from `useAudioPreferences`; turning sfx on plays
 * the confirmation tap inside the provider, as the old switches did. Without an AudioProvider
 * (`available` false) no switches are drawn and a short note is shown instead.
 * `exit` is passed only by the Stage: it gives the player the way out the HUD's back arrow used to
 * be. Callers that must mute shortcuts while it is open track their own open state.
 */

"use client";

import { Modal } from "@/components/ui/Modal";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { useAudioPreferences } from "./AudioProvider";

export interface SettingsDialogProps {
  onClose: () => void;
  /** Optional exit button at the bottom (Stage only). `testId` defaults to `settings-exit`. */
  exit?: { label: string; onExit: () => void; testId?: string };
}

const TITLE_ID = "settings-dialog-title";

const SWITCH =
  "flex min-h-11 min-w-[72px] cursor-pointer items-center justify-center border-2 px-3 font-mono text-[13px] font-bold";

function SwitchRow({
  label,
  on,
  onToggle,
  testId,
}: {
  label: string;
  on: boolean;
  onToggle: () => void;
  testId: string;
}) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 border-b border-smoke py-2">
      <span className="font-mono text-[14px] text-cream">{label}</span>
      <button
        type="button"
        data-testid={testId}
        aria-label={label}
        aria-pressed={on}
        onClick={onToggle}
        className={`${SWITCH} ${on ? "border-ember bg-ember text-ink" : "border-smoke bg-ink text-muted"}`}
      >
        {on ? "on" : "off"}
      </button>
    </div>
  );
}

export function SettingsDialog({ onClose, exit }: SettingsDialogProps) {
  const { available, preferences, setMusic, setSfx } = useAudioPreferences();

  return (
    <Modal
      onClose={onClose}
      labelledBy={TITLE_ID}
      data-testid="settings-dialog"
      className="p-5 md:max-w-[480px] md:p-6"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id={TITLE_ID} className="m-0 min-w-0 flex-1">
          <SectionLabel number="01" title="SETTINGS" />
        </h2>
        <button
          type="button"
          data-testid="settings-close"
          onClick={onClose}
          className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center border-2 border-smoke bg-ink px-3 font-mono text-[13px] font-bold text-cream"
        >
          Close
        </button>
      </div>

      {available ? (
        <div role="group" aria-label="Sound" className="flex flex-col">
          <SwitchRow label="Music" on={preferences.music} onToggle={() => setMusic(!preferences.music)} testId="audio-music-toggle" />
          <SwitchRow
            label="Sound effects"
            on={preferences.sfx}
            onToggle={() => setSfx(!preferences.sfx)}
            testId="audio-sfx-toggle"
          />
        </div>
      ) : (
        <p data-testid="settings-no-audio" className="m-0 font-mono text-[13px] text-muted">
          Sound is not available here.
        </p>
      )}

      {exit && (
        <button
          type="button"
          data-testid={exit.testId ?? "settings-exit"}
          onClick={exit.onExit}
          className="mt-6 flex min-h-11 w-full cursor-pointer items-center justify-center border-2 border-cream bg-transparent px-5 font-mono text-[14px] font-bold text-cream"
        >
          {exit.label}
        </button>
      )}
    </Modal>
  );
}
