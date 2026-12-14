/**
 * Issue-detail constants.
 *
 * Real bug fixed 2026-09-26: this used to be its OWN hardcoded copy
 * (`"u-yk"`, the seeded admin), separate from the live binding
 * `@/lib/issues/viewPrefs`'s `CURRENT_USER_ID` that `AuthContext` actually
 * updates after login/signup. Every consumer that imported from HERE instead
 * of from viewPrefs.ts (WorkspaceMenu's account-email display, and every
 * issue-detail surface below) silently kept showing/attributing the SEEDED
 * ADMIN's identity forever, regardless of who was actually signed in — e.g. a
 * brand-new signup's workspace menu showed the admin's email. Re-exporting
 * the real one here instead of shadowing it fixes every consumer at once.
 */
export { CURRENT_USER_ID } from "@/lib/issues/viewPrefs";
