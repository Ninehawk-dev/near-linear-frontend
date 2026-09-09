"use client";

/**
 * `/invites/:token/accept` (docs/IMPLEMENTATION_PLAN.md Phase 11, task 2) — the invitee clicks the
 * emailed link and lands here, unauthenticated. Mirrors `frontend/src/app/(app)/login/LoginView.tsx`'s
 * visual language (same centered-column layout, same field/label/button shapes) since this is the
 * same class of screen: no app chrome, a single auth-adjacent form.
 *
 * Name/password are always collected — if the backend resolves the invite's email to an account
 * that already exists (elsewhere in this deployment), it simply ignores them and signs that
 * account into this workspace instead. There's no way to tell which case applies before submitting
 * (no public "preview an invite" endpoint), so asking once up front is simpler than branching UI on
 * a guess.
 */

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { AuthApiError, useAuth } from "@/lib/auth/AuthContext";
import { ProductMark } from "../../../login/glyphs";
import styles from "./accept.module.css";

export function AcceptInviteView({ token }: { token: string }) {
  const router = useRouter();
  const { acceptInvite } = useAuth();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const submit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (name.trim() === "") {
        setError("Enter your name.");
        return;
      }
      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }
      setError("");
      setSubmitting(true);
      try {
        await acceptInvite(token, { name: name.trim(), password });
        router.push("/app");
      } catch (err) {
        setError(
          err instanceof AuthApiError
            ? err.message
            : "This invite link is invalid or has expired.",
        );
      } finally {
        setSubmitting(false);
      }
    },
    [acceptInvite, token, name, password, router],
  );

  return (
    <div className={styles.ground}>
      <div id="skip-nav" tabIndex={-1} />
      <div className={styles.column}>
        <span className={styles.mark}>
          <ProductMark size={32} />
        </span>
        <h1 className={styles.title}>Join your workspace</h1>
        <form className={styles.form} onSubmit={(e) => void submit(e)} noValidate>
          <label className={styles.fieldLabel} htmlFor="accept-name">
            Your name
          </label>
          <Input
            id="accept-name"
            ref={nameRef}
            type="text"
            name="name"
            autoFocus
            autoComplete="name"
            placeholder="Your name"
            value={name}
            onChange={(e) => {
              setName(e.currentTarget.value);
              setError("");
            }}
          />

          <label className={styles.fieldLabel} htmlFor="accept-password">
            Password
          </label>
          <Input
            id="accept-password"
            type="password"
            name="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => {
              setPassword(e.currentTarget.value);
              setError("");
            }}
          />
          <span className={styles.hint}>
            Already have an account with this invite's email? Your existing account joins this
            workspace instead — the password above is only used to create a new one.
          </span>

          <p className={styles.error} role="alert">
            {error}
          </p>
          <Button
            type="submit"
            variant="primary"
            size={44}
            className={styles.submit}
            disabled={submitting}
          >
            {submitting ? "Joining…" : "Accept & join"}
          </Button>
        </form>
      </div>
    </div>
  );
}
