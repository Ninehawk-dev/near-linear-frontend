"use client";

/**
 * Settings → Admin → Roles & Permissions (docs/IMPLEMENTATION_PLAN.md Phase 11, task 8) — the
 * first UI for Phase 5's RBAC/ABAC engine. Unlike every other Settings screen, this one has no
 * local-first store behind it: roles/attributes/assignments are server-internal REST resources
 * (`@/lib/admin/adminApi`), so state here is a plain fetch-on-mount, not a MobX pool read.
 */

import { useCallback, useEffect, useState } from "react";
import { observer } from "mobx-react-lite";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import {
  SettingsCard,
  SettingsCustomRow,
  SettingsEmptyRow,
  SettingsPageHeader,
  SettingsSection,
  SettingsSections,
} from "@/components/settings/SettingsPage";
import { useStore } from "@/lib/data/DataProvider";
import {
  AdminApiError,
  adminApi,
  type AdminAttribute,
  type AdminRole,
} from "@/lib/admin/adminApi";
import { showToast } from "@/lib/toast";
import styles from "@/components/settings/settings.module.css";

interface RoleDraft {
  id: string | null; // null = creating
  name: string;
  description: string;
  isSystem: boolean;
  attributeKeys: Set<string>;
}

function draftFromRole(role: AdminRole): RoleDraft {
  return {
    id: role.id,
    name: role.name,
    description: role.description ?? "",
    isSystem: role.isSystem,
    attributeKeys: new Set(role.attributes.map((a) => a.key)),
  };
}

const EMPTY_DRAFT: RoleDraft = {
  id: null,
  name: "",
  description: "",
  isSystem: false,
  attributeKeys: new Set(),
};

export const RolesView = observer(function RolesView() {
  const store = useStore();
  const [roles, setRoles] = useState<AdminRole[] | null>(null);
  const [attributes, setAttributes] = useState<AdminAttribute[] | null>(null);
  const [draft, setDraft] = useState<RoleDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [dialogError, setDialogError] = useState("");

  const reload = useCallback(async () => {
    const [nextRoles, nextAttributes] = await Promise.all([adminApi.listRoles(), adminApi.listAttributes()]);
    setRoles(nextRoles);
    setAttributes(nextAttributes);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const saveDraft = async () => {
    if (draft === null) return;
    const name = draft.name.trim();
    if (name === "") {
      setDialogError("Give this role a name.");
      return;
    }
    setSaving(true);
    setDialogError("");
    try {
      if (draft.id === null) {
        await adminApi.createRole({
          name,
          description: draft.description.trim() || undefined,
          attributeKeys: [...draft.attributeKeys],
        });
        showToast(`Created the "${name}" role`);
      } else {
        await adminApi.updateRole(draft.id, {
          name: draft.isSystem ? undefined : name,
          description: draft.description.trim() || undefined,
          attributeKeys: [...draft.attributeKeys],
        });
        showToast(`Saved "${name}"`);
      }
      setDraft(null);
      await reload();
    } catch (err) {
      setDialogError(err instanceof AdminApiError ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const deleteDraft = async () => {
    if (draft === null || draft.id === null) return;
    try {
      await adminApi.deleteRole(draft.id);
      showToast(`Deleted "${draft.name}"`);
      setDraft(null);
      await reload();
    } catch (err) {
      setDialogError(err instanceof AdminApiError ? err.message : "Something went wrong.");
    }
  };

  return (
    <>
      <SettingsPageHeader
        title="Roles & Permissions"
        description="Roles bundle attributes (Phase 5's RBAC/ABAC engine) into a name you can assign to a member — editing a role's attributes changes what every holder can do immediately."
      />

      <SettingsSections>
        <SettingsSection
          id="roles"
          title="Roles"
          description="The admin/member/guest roles ship with the workspace; custom roles are yours to shape."
        >
          <SettingsCard
            footer={
              <>
                <span className={styles.fieldHint}>
                  {roles === null ? "Loading…" : `${roles.length} ${roles.length === 1 ? "role" : "roles"}`}
                </span>
                <Button
                  variant="secondary"
                  size={32}
                  disabled={attributes === null}
                  onClick={() => {
                    setDialogError("");
                    setDraft(EMPTY_DRAFT);
                  }}
                >
                  New role
                </Button>
              </>
            }
          >
            {roles === null ? (
              <SettingsEmptyRow>Loading roles…</SettingsEmptyRow>
            ) : roles.length === 0 ? (
              <SettingsEmptyRow>No roles yet.</SettingsEmptyRow>
            ) : (
              roles.map((role) => (
                <SettingsCustomRow key={role.id}>
                  <span className={styles.rowText}>
                    <span className={styles.rowLabel}>
                      {role.name}
                      {role.isSystem ? <span className={styles.pillTag}>System</span> : null}
                    </span>
                    <span className={styles.rowDescription}>
                      {role.attributes.length} {role.attributes.length === 1 ? "attribute" : "attributes"}
                      {role.description ? ` · ${role.description}` : ""}
                    </span>
                  </span>
                  <span className={styles.rowControl}>
                    <Button
                      variant="ghost"
                      size={32}
                      onClick={() => {
                        setDialogError("");
                        setDraft(draftFromRole(role));
                      }}
                    >
                      Manage
                    </Button>
                  </span>
                </SettingsCustomRow>
              ))
            )}
          </SettingsCard>
        </SettingsSection>

        <AssignmentSection
          users={store.all("User")}
          teams={store.all("Team")}
          roles={roles ?? []}
        />
      </SettingsSections>

      <Dialog
        open={draft !== null}
        onOpenChange={(next) => {
          if (!next) setDraft(null);
        }}
        width={480}
        label={draft?.id === null ? "New role" : `Manage ${draft?.name ?? "role"}`}
      >
        {draft === null || attributes === null ? null : (
          <>
            <div className={styles.dialogHeader}>
              <span className={styles.dialogTitle}>{draft.id === null ? "New role" : "Manage role"}</span>
            </div>
            <div className={styles.dialogBody}>
              <Input
                inputSize="sm"
                placeholder="Role name"
                aria-label="Role name"
                value={draft.name}
                disabled={draft.isSystem}
                onChange={(e) => setDraft({ ...draft, name: e.currentTarget.value })}
              />
              <Input
                inputSize="sm"
                placeholder="Description (optional)"
                aria-label="Role description"
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.currentTarget.value })}
              />
              <div className={styles.toggleList}>
                {attributes.map((attribute) => (
                  <div key={attribute.id} className={styles.toggleRow}>
                    <Checkbox
                      checked={draft.attributeKeys.has(attribute.key)}
                      onChange={(checked) => {
                        const next = new Set(draft.attributeKeys);
                        if (checked) next.add(attribute.key);
                        else next.delete(attribute.key);
                        setDraft({ ...draft, attributeKeys: next });
                      }}
                      label={`${attribute.name} — ${attribute.description}`}
                    />
                  </div>
                ))}
              </div>
              {dialogError !== "" ? <span className={styles.error}>{dialogError}</span> : null}
            </div>
            <div className={styles.dialogFooter}>
              {draft.id !== null && !draft.isSystem ? (
                <Button variant="ghost" size={32} onClick={() => void deleteDraft()}>
                  Delete
                </Button>
              ) : null}
              <span style={{ flex: 1 }} />
              <Button variant="secondary" size={32} onClick={() => setDraft(null)}>
                Cancel
              </Button>
              <Button variant="primary" size={32} disabled={saving} onClick={() => void saveDraft()}>
                {saving ? "Saving…" : "Save"}
              </Button>
            </div>
          </>
        )}
      </Dialog>
    </>
  );
});

function AssignmentSection({
  users,
  teams,
  roles,
}: {
  users: { id: string; displayName: string }[];
  teams: { id: string; name: string }[];
  roles: AdminRole[];
}) {
  const [userId, setUserId] = useState<string>("");
  const [assignments, setAssignments] = useState<
    { roleId: string; roleName: string; scopeTeamId?: string }[] | null
  >(null);

  // Same reason as WorkflowRulesView's team default — the store is still hydrating on first
  // render, so `users` starts empty.
  useEffect(() => {
    if (userId === "" && users.length > 0) setUserId(users[0]!.id);
  }, [userId, users]);
  const [pickedRoleId, setPickedRoleId] = useState<string>("");
  const [pickedTeamId, setPickedTeamId] = useState<string>("");

  const loadAssignments = useCallback(async (forUserId: string) => {
    if (forUserId === "") {
      setAssignments([]);
      return;
    }
    setAssignments(null);
    setAssignments(await adminApi.getUserRoles(forUserId));
  }, []);

  useEffect(() => {
    void loadAssignments(userId);
  }, [userId, loadAssignments]);

  const assign = async () => {
    if (userId === "" || pickedRoleId === "") return;
    await adminApi.assignUserRole(userId, pickedRoleId, pickedTeamId ? { scopeTeamId: pickedTeamId } : undefined);
    showToast("Role assigned");
    await loadAssignments(userId);
  };

  const revoke = async (roleId: string, scopeTeamId?: string) => {
    await adminApi.revokeUserRole(userId, roleId, scopeTeamId ? { scopeTeamId } : undefined);
    showToast("Role revoked");
    await loadAssignments(userId);
  };

  return (
    <SettingsSection
      id="role-assignments"
      title="Assign roles to members"
      description="A role can be granted workspace-wide, or scoped to a single team — e.g. a 'Team Lead' role that only grants team:manage for one team."
    >
      <SettingsCard>
        <SettingsCustomRow>
          <span className={styles.inlineForm}>
            <Select
              label="Member"
              value={userId}
              onValueChange={setUserId}
              options={users.map((u) => ({ value: u.id, label: u.displayName }))}
            />
          </span>
        </SettingsCustomRow>

        {assignments === null ? (
          <SettingsEmptyRow>Loading…</SettingsEmptyRow>
        ) : assignments.length === 0 ? (
          <SettingsEmptyRow>No custom role assignments for this member yet.</SettingsEmptyRow>
        ) : (
          assignments.map((a, i) => (
            <SettingsCustomRow key={`${a.roleId}-${a.scopeTeamId ?? "ws"}-${i}`}>
              <span className={styles.rowText}>
                <span className={styles.rowLabel}>{a.roleName}</span>
                <span className={styles.rowDescription}>
                  {a.scopeTeamId
                    ? `Scoped to ${teams.find((t) => t.id === a.scopeTeamId)?.name ?? a.scopeTeamId}`
                    : "Workspace-wide"}
                </span>
              </span>
              <span className={styles.rowControl}>
                <Button variant="ghost" size={32} onClick={() => void revoke(a.roleId, a.scopeTeamId)}>
                  Revoke
                </Button>
              </span>
            </SettingsCustomRow>
          ))
        )}

        <SettingsCustomRow>
          <span className={styles.inlineForm}>
            <Select
              label="Role to assign"
              value={pickedRoleId}
              onValueChange={setPickedRoleId}
              options={roles.map((r) => ({ value: r.id, label: r.name }))}
            />
            <Select
              label="Scope"
              value={pickedTeamId}
              onValueChange={setPickedTeamId}
              options={[
                { value: "", label: "Workspace-wide" },
                ...teams.map((t) => ({ value: t.id, label: t.name })),
              ]}
            />
            <Button variant="secondary" size={32} disabled={pickedRoleId === ""} onClick={() => void assign()}>
              Assign
            </Button>
          </span>
        </SettingsCustomRow>
      </SettingsCard>
    </SettingsSection>
  );
}
