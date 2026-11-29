/**
 * SettingsGear and SettingsLauncher: the gear button that opens the settings dialog.
 *
 * Why: the audio switches are no longer drawn on Home, the Stage HUD or the world-building
 * screen; one 44 px gear icon replaces them. `SettingsGear` is the bare button (the Stage owns its
 * open state so it can mute shortcuts). `SettingsLauncher` pairs it with its own open state and a
 * `SettingsDialog` without an exit button, for Home and the generation screen.
 */

"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { SettingsDialog } from "./SettingsDialog";

export function SettingsGear({
  onClick,
  disabled = false,
  className = "border-2 border-smoke bg-ink text-cream",
}: {
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      data-testid="settings-open"
      aria-label="Settings"
      aria-haspopup="dialog"
      onClick={onClick}
      disabled={disabled}
      className={`flex h-11 w-11 shrink-0 items-center justify-center p-0 ${disabled ? "cursor-default" : "cursor-pointer"} ${className}`}
    >
      <Icon name="settings" size={20} />
    </button>
  );
}

export function SettingsLauncher({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <SettingsGear onClick={() => setOpen(true)} className={className} />
      {open && <SettingsDialog onClose={() => setOpen(false)} />}
    </>
  );
}
