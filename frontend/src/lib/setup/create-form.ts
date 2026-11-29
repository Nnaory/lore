/**
 * Create-story form state
 *
 * Pure reducer and selectors behind the /create page: the material the user
 * provided, which sections they selected and advanced options. There is no world
 * (genre) choice: every story is Halloween-themed and the backend decides that.
 * No React, no I/O — testable directly.
 */

import type { ExtractedDocument } from "@/lib/types/document";
import type { IngestFailure } from "@/lib/ingest/errors";
import type { GenerationRequest } from "@/lib/contracts/generation-request";
import { buildMaterialText } from "@/lib/ingest/material-text";
import { MAX_MATERIAL_CHARS, MIN_MATERIAL_CHARS } from "@/lib/ingest/limits";

/** Number of chapters (= concepts) in the story, 1..5. */
export type ChapterCount = 1 | 2 | 3 | 4 | 5;

export const DEFAULT_CHAPTERS: ChapterCount = 3;

/** Narrows an unknown value to a ChapterCount (integers 1..5 only). */
export function isChapterCount(value: unknown): value is ChapterCount {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;
}

export type StoryLanguage = "en" | "id";

/** Longest custom instruction the form accepts. */
export const MAX_INSTRUCTIONS_CHARS = 500;

export type DocumentState =
  | { status: "empty" }
  | { status: "reading"; requestId: number; fileName: string }
  | { status: "ready"; document: ExtractedDocument; selected: string[] }
  | { status: "error"; fileName: string; error: IngestFailure };

export type CreateFormState = {
  doc: DocumentState;
  chapters: ChapterCount;
  language: StoryLanguage;
  customInstructions: string;
};

export const initialCreateFormState: CreateFormState = {
  doc: { status: "empty" },
  chapters: DEFAULT_CHAPTERS,
  language: "en",
  customInstructions: "",
};

export type CreateFormAction =
  /** Back to an empty form (e.g. after a story was built and saved). */
  | { type: "reset" }
  /** A file started reading. `requestId` must increase with every read. */
  | { type: "read_started"; requestId: number; fileName: string }
  | { type: "read_succeeded"; requestId: number; document: ExtractedDocument }
  | { type: "read_failed"; requestId: number; fileName: string; error: IngestFailure }
  | { type: "document_cleared" }
  | { type: "section_toggled"; sectionId: string }
  | { type: "all_sections_set"; selected: boolean }
  | { type: "chapters_set"; chapters: number }
  | { type: "language_set"; language: StoryLanguage }
  | { type: "instructions_set"; text: string };

/** True when a read result belongs to the read currently in progress. */
function isCurrentRead(doc: DocumentState, requestId: number): boolean {
  return doc.status === "reading" && doc.requestId === requestId;
}

export function createFormReducer(state: CreateFormState, action: CreateFormAction): CreateFormState {
  switch (action.type) {
    case "reset":
      return initialCreateFormState;

    case "read_started":
      return { ...state, doc: { status: "reading", requestId: action.requestId, fileName: action.fileName } };

    case "read_succeeded":
      // Ignore results from a file the user has since replaced or removed.
      if (!isCurrentRead(state.doc, action.requestId)) return state;
      return {
        ...state,
        doc: {
          status: "ready",
          document: action.document,
          selected: action.document.sections.map((s) => s.section_id),
        },
      };

    case "read_failed":
      if (!isCurrentRead(state.doc, action.requestId)) return state;
      return { ...state, doc: { status: "error", fileName: action.fileName, error: action.error } };

    case "document_cleared":
      return { ...state, doc: { status: "empty" } };

    case "section_toggled": {
      if (state.doc.status !== "ready") return state;
      const { selected } = state.doc;
      const next = selected.includes(action.sectionId)
        ? selected.filter((id) => id !== action.sectionId)
        : [...selected, action.sectionId];
      return { ...state, doc: { ...state.doc, selected: next } };
    }

    case "all_sections_set":
      if (state.doc.status !== "ready") return state;
      return {
        ...state,
        doc: {
          ...state.doc,
          selected: action.selected ? state.doc.document.sections.map((s) => s.section_id) : [],
        },
      };

    case "chapters_set":
      // Out-of-range or non-integer values are ignored; the reducer never throws.
      if (!isChapterCount(action.chapters)) return state;
      return { ...state, chapters: action.chapters };

    case "language_set":
      return { ...state, language: action.language };

    case "instructions_set":
      return { ...state, customInstructions: action.text.slice(0, MAX_INSTRUCTIONS_CHARS) };
  }
}

// ---------------------------------------------------------------------------
// Selectors
// ---------------------------------------------------------------------------

/** The text that will be sent for the selected sections ("" when there is none). */
export function selectMaterialText(state: CreateFormState): string {
  if (state.doc.status !== "ready") return "";
  return buildMaterialText(state.doc.document, state.doc.selected);
}

export type SubmitBlocker =
  | "no_document"
  | "reading"
  | "no_sections"
  | "too_short"
  | "too_long";

/**
 * Why the form cannot be submitted yet, or null when it can.
 * Pass `materialText` when it is already computed to avoid rebuilding it.
 */
export function selectSubmitBlocker(
  state: CreateFormState,
  materialText: string = selectMaterialText(state)
): SubmitBlocker | null {
  if (state.doc.status === "reading") return "reading";
  if (state.doc.status !== "ready") return "no_document";
  if (state.doc.selected.length === 0) return "no_sections";
  if (materialText.length < MIN_MATERIAL_CHARS) return "too_short";
  if (materialText.length > MAX_MATERIAL_CHARS) return "too_long";
  return null;
}

/** The generation request for this form, or null if it is not ready. */
export function buildWorkflowRequest(state: CreateFormState): GenerationRequest | null {
  const material = selectMaterialText(state);
  if (selectSubmitBlocker(state, material) !== null) return null;
  if (state.doc.status !== "ready") return null;

  const { document } = state.doc;
  const instructions = state.customInstructions.trim() || undefined;
  return {
    materials: [
      {
        material,
        context: {
          source_file_name: document.file_name,
          source_file_type: document.file_type,
          chapters: state.chapters,
          // Legacy field for older backends that only know short (3) and medium (5).
          story_length: state.chapters <= 3 ? "short" : "medium",
          language: state.language,
        },
      },
    ],
    campaignOptions: {
      language: state.language,
      customInstructions: instructions,
    },
    storyOptions: {
      // One concept per chapter: the chosen chapter count (1..5) is the concept limit.
      conceptsPerChapter: 1,
      includeBossChapter: true,
      language: state.language,
      customInstructions: instructions,
    },
  };
}
