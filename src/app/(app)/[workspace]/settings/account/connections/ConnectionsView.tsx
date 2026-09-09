"use client";

import { observer } from "mobx-react-lite";
import { Button } from "@/components/ui/Button";
import {
  SettingsCard,
  SettingsPageHeader,
  SettingsRow,
  SettingsSection,
  SettingsSections,
} from "@/components/settings/SettingsPage";
import { useStore } from "@/lib/data/DataProvider";
import { useAuth } from "@/lib/auth/AuthContext";
import styles from "@/components/settings/settings.module.css";

/**
 * Settings → Account → Connected accounts. Email + password
 * (docs/IMPLEMENTATION_PLAN.md Phase 3b) is the only real login method — no
 * OAuth provider is wired up (dropped, not deferred, per explicit direction).
 * Passkey/SAML stay listed as not-yet-available, matching the backend's
 * `501` stubs, rather than pretending they don't exist.
 */

const UNAVAILABLE_METHODS = [
  {
    key: "passkey",
    label: "Passkey",
    description: "Passwordless sign-in — not available in this build",
  },
  {
    key: "saml",
    label: "SAML SSO",
    description: "Sign in through your organization's identity provider — not available in this build",
  },
] as const;

export const ConnectionsView = observer(function ConnectionsView() {
  const store = useStore();
  const { user: authUser } = useAuth();

  return (
    <>
      <SettingsPageHeader
        title="Connected accounts"
        description="The sign-in methods linked to this account."
      />

      <SettingsSections>
        <SettingsSection
          id="login-methods"
          title="Login methods"
          description="Your email is the unique identifier across every workspace you belong to."
        >
          <SettingsCard>
            <SettingsRow
              label="Email + password"
              description={authUser !== null ? `Signed in as ${authUser.email}` : "Email"}
              control={
                <span className={styles.pillTag} data-tone="on">
                  Connected
                </span>
              }
            />
            {UNAVAILABLE_METHODS.map((method) => (
              <SettingsRow
                key={method.key}
                label={method.label}
                description={method.description}
                control={
                  <Button variant="secondary" size={32} disabled>
                    Connect
                  </Button>
                }
              />
            ))}
          </SettingsCard>
        </SettingsSection>

        <SettingsSection
          id="workspaces"
          title="Workspaces"
          description="Workspaces this account can switch between."
        >
          <SettingsCard>
            <SettingsRow
              label={store.all("Workspace")[0]?.name ?? "Workspace"}
              description={`${store.all("Team").length} teams · you are signed in here`}
              control={
                <span className={styles.pillTag} data-tone="on">
                  Current
                </span>
              }
            />
            <SettingsRow
              label="Join another workspace"
              description="Needs an invite link, an approved email domain, or an admin invite"
              control={
                <Button variant="secondary" size={32} disabled>
                  Join
                </Button>
              }
            />
          </SettingsCard>
        </SettingsSection>
      </SettingsSections>
    </>
  );
});
