/**
 * Onboarding progress — a per-browser UX flag, unrelated to *who* is signed in. That part now
 * lives in `AuthContext.tsx` (docs/IMPLEMENTATION_PLAN.md Phase 4), backed by the real backend's
 * httpOnly session cookie; this file used to also hold a fake localStorage-based auth session
 * before that existed, which is why the name is "session.ts" for what's now purely onboarding
 * state. Not worth renaming for a one-purpose file with this few call sites.
 */

export const ONBOARDING_STORAGE_KEY = "linearOnboarding";

export interface OnboardingState {
  /** ISO-8601 — set once the last step is finished or skipped. */
  completedAt?: string;
  /** Highest step index the user has reached (resume support). */
  lastStep?: string;
}

function readJSON<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJSON(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode / quota — the session simply does not persist */
  }
}

export function readOnboarding(): OnboardingState {
  return readJSON<OnboardingState>(ONBOARDING_STORAGE_KEY) ?? {};
}

export function isOnboarded(): boolean {
  return typeof readOnboarding().completedAt === "string";
}

export function markStepReached(step: string): void {
  writeJSON(ONBOARDING_STORAGE_KEY, { ...readOnboarding(), lastStep: step });
}

export function markOnboarded(): void {
  writeJSON(ONBOARDING_STORAGE_KEY, {
    ...readOnboarding(),
    completedAt: new Date().toISOString(),
  });
}
