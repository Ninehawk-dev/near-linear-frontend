"use client";

/**
 * Settings → Admin → Workflow Rules (docs/IMPLEMENTATION_PLAN.md Phase 11, task 9) — configures
 * Phase 8's opt-in workflow transition engine per team. A team with zero rules stays fully
 * permissive (today's behavior); this screen is the only way to add restrictions.
 *
 * Server-internal REST resource (`@/lib/admin/adminApi`), like RolesView — not a wire model, so no
 * `client.queue`/`store` here for the rules themselves (team/category data still comes from the
 * store, same as every other Settings screen).
 */

import { useCallback, useEffect, useState } from "react";
import { observer } from "mobx-react-lite";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import {
  SettingsCard,
  SettingsCustomRow,
  SettingsEmptyRow,
  SettingsPageHeader,
  SettingsSection,
  SettingsSections,
} from "@/components/settings/SettingsPage";
import { CATEGORY_ORDER } from "@/lib/data/store";
import type { StateCategory } from "@/lib/data/types";
import { useStore } from "@/lib/data/DataProvider";
import { AdminApiError, adminApi, type AdminTransitionRule } from "@/lib/admin/adminApi";
import { showToast } from "@/lib/toast";
import styles from "@/components/settings/settings.module.css";

const CATEGORY_LABEL: Record<StateCategory, string> = {
  triage: "Triage",
  backlog: "Backlog",
  unstarted: "Unstarted",
  started: "In Progress",
  completed: "Completed",
  canceled: "Canceled",
};

const CATEGORY_OPTIONS = CATEGORY_ORDER.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }));

export const WorkflowRulesView = observer(function WorkflowRulesView() {
  const store = useStore();
  const teams = store.all("Team").slice().sort((a, b) => a.sortOrder - b.sortOrder);
  const [teamId, setTeamId] = useState<string>("");

  // The store is still hydrating on first render (before bootstrap resolves), so `teams` starts
  // empty — default to the first team once it actually has one, but only once (never override an
  // admin's deliberate pick).
  useEffect(() => {
    if (teamId === "" && teams.length > 0) setTeamId(teams[0]!.id);
  }, [teamId, teams]);
  const [rules, setRules] = useState<AdminTransitionRule[] | null>(null);
  const [fromCategory, setFromCategory] = useState<string>(CATEGORY_ORDER[0]);
  const [toCategory, setToCategory] = useState<string>(CATEGORY_ORDER[1] ?? CATEGORY_ORDER[0]);
  const [error, setError] = useState("");

  const reload = useCallback(async (forTeamId: string) => {
    if (forTeamId === "") {
      setRules([]);
      return;
    }
    setRules(null);
    setRules(await adminApi.listTransitionRules(forTeamId));
  }, []);

  useEffect(() => {
    void reload(teamId);
  }, [teamId, reload]);

  const createRule = async () => {
    setError("");
    try {
      await adminApi.createTransitionRule(teamId, { fromCategory, toCategory });
      showToast("Transition rule added");
      await reload(teamId);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "Something went wrong.");
    }
  };

  const deleteRule = async (ruleId: string) => {
    await adminApi.deleteTransitionRule(teamId, ruleId);
    showToast("Transition rule removed");
    await reload(teamId);
  };

  return (
    <>
      <SettingsPageHeader
        title="Workflow Rules"
        description="Restrict which category-to-category state transitions a team allows. No rules for a team means any transition is allowed, same as today."
      />

      <SettingsSections>
        <SettingsSection id="workflow-rules" title="Team">
          <SettingsCard>
            <SettingsCustomRow>
              <span className={styles.inlineForm}>
                <Select
                  label="Team"
                  value={teamId}
                  onValueChange={setTeamId}
                  options={teams.map((t) => ({ value: t.id, label: t.name }))}
                />
              </span>
            </SettingsCustomRow>
          </SettingsCard>
        </SettingsSection>

        <SettingsSection
          id="rules"
          title="Rules"
          description={
            rules !== null && rules.length === 0
              ? "No rules for this team — every category-to-category move is currently allowed."
              : undefined
          }
        >
          <SettingsCard
            footer={
              <span className={styles.inlineForm}>
                <Select
                  label="From"
                  value={fromCategory}
                  onValueChange={setFromCategory}
                  options={CATEGORY_OPTIONS}
                />
                <span className={styles.fieldHint}>→</span>
                <Select label="To" value={toCategory} onValueChange={setToCategory} options={CATEGORY_OPTIONS} />
                <Button variant="secondary" size={32} disabled={teamId === ""} onClick={() => void createRule()}>
                  Add rule
                </Button>
              </span>
            }
          >
            {rules === null ? (
              <SettingsEmptyRow>Loading…</SettingsEmptyRow>
            ) : rules.length === 0 ? (
              <SettingsEmptyRow>No rules yet.</SettingsEmptyRow>
            ) : (
              rules.map((rule) => (
                <SettingsCustomRow key={rule.id}>
                  <span className={styles.rowText}>
                    <span className={styles.rowLabel}>
                      {CATEGORY_LABEL[rule.fromCategory as StateCategory] ?? rule.fromCategory} →{" "}
                      {CATEGORY_LABEL[rule.toCategory as StateCategory] ?? rule.toCategory}
                    </span>
                    {rule.requiredAttribute ? (
                      <span className={styles.rowDescription}>Requires {rule.requiredAttribute}</span>
                    ) : null}
                  </span>
                  <span className={styles.rowControl}>
                    <Button variant="ghost" size={32} onClick={() => void deleteRule(rule.id)}>
                      Delete
                    </Button>
                  </span>
                </SettingsCustomRow>
              ))
            )}
          </SettingsCard>
          {error !== "" ? <span className={styles.error}>{error}</span> : null}
        </SettingsSection>
      </SettingsSections>
    </>
  );
});
