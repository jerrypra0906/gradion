/**
 * The "Kenalkan anak" wizard keeps an unfinished child + assessment in
 * localStorage. Beranda and the children list read the same draft so a parent
 * who paused ("Istirahat dulu, lanjutkan nanti") can find the way back.
 */

// v3: sliders replaced by anchored plain-language choices and nothing is
// pre-selected, so v2 drafts (whose F/S defaulted to "0") would resurrect a
// guessed "never" as a real answer. Old drafts are ignored.
export const CHILD_DRAFT_VERSION = 'v3';

export const childDraftKey = (userId: number | string) =>
  `gradion-child-draft-${CHILD_DRAFT_VERSION}:${userId}`;

export type ChildDraftSummary = {
  /** Child's name as typed so far; may be empty. */
  name: string;
  /** 1 = profile, 2 = practice habits, 3 = assessment questions. */
  step: 1 | 2 | 3;
};

export function readChildDraftSummary(userId: number | string | undefined | null): ChildDraftSummary | null {
  if (userId === undefined || userId === null || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(childDraftKey(userId));
    if (!raw) return null;
    const draft = JSON.parse(raw) as { step?: number; formData?: { name?: string } } | null;
    if (!draft || typeof draft !== 'object') return null;
    const step = draft.step === 3 ? 3 : draft.step === 2 ? 2 : 1;
    const name = String(draft.formData?.name ?? '').trim();
    // An untouched first screen is not worth a "continue" prompt.
    if (step === 1 && !name) return null;
    return { name, step };
  } catch {
    return null;
  }
}
