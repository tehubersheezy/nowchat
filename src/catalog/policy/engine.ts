/**
 * UI Policy engine.
 *
 * Catalog UI policies have:
 *   conditions: [{ field: "IO:<id>", oper, value, type, or? }]
 *   actions:    [{ name: "IO:<id>", visible, mandatory, disabled, cleared, value, fieldMessage, fieldMessageType }]
 *   reverse:    boolean — when true, applying inverse actions when conditions don't match
 *   onload:     boolean — fire on initial load
 *
 * Operators we support: =, !=, IN, NOT IN, ISEMPTY, ISNOTEMPTY, NOT LIKE, LIKE, >, <, >=, <=
 *
 * This module is purely state-in / state-out. The orchestrator runs it after
 * every form change (and once on load), and routes the resulting actions
 * through `gForm` so policies and client scripts compose through one path.
 */

import type { FormState } from "../formState";
import type { GForm } from "../gForm";

export type PolicyCondition = {
  field: string; // "IO:<sys_id>"
  oper: string; // "=", "IN", "NOT IN", "ISEMPTY", "NOT LIKE", ...
  value: string;
  type: string;
  or?: boolean; // group connector: when true, OR with prior; otherwise AND
  newquery?: boolean;
};

export type PolicyAction = {
  name: string; // "IO:<sys_id>"
  visible?: "true" | "false" | "ignore" | string;
  mandatory?: "true" | "false" | "ignore" | string;
  disabled?: "true" | "false" | "ignore" | string;
  cleared?: "true" | "false" | string;
  valueAction?: string;
  value?: string;
  fieldMessageType?: string;
  fieldMessage?: string;
  sysId?: string;
};

export type UIPolicy = {
  sys_id: string;
  short_description?: string;
  reverse?: boolean;
  onload?: boolean;
  conditions?: PolicyCondition[];
  actions?: PolicyAction[];
  /** rare; ignored in v2 */
  script_true?: string;
  script_false?: string;
};

function rawValueAt(state: FormState, ref: string): unknown {
  if (!ref) return "";
  const stripped = ref.startsWith("IO:") ? ref.slice(3) : ref;
  const name = state.idToName[stripped] ?? (state.fields[ref] ? ref : null);
  if (!name) return "";
  return state.fields[name]?.value ?? "";
}

function compareEq(a: unknown, b: string): boolean {
  if (a == null) return b === "";
  // Booleans-as-strings are common in SN.
  if (a === true) return b === "true" || b === "1" || b === "yes";
  if (a === false) return b === "false" || b === "0" || b === "no";
  return String(a) === b;
}

function compareLike(a: unknown, b: string): boolean {
  return String(a ?? "").toLowerCase().includes(b.toLowerCase());
}

function evalCondition(state: FormState, c: PolicyCondition): boolean {
  const v = rawValueAt(state, c.field);
  switch (c.oper) {
    case "=":
      return compareEq(v, c.value);
    case "!=":
      return !compareEq(v, c.value);
    case "IN":
      return c.value.split(",").some((part) => compareEq(v, part.trim()));
    case "NOT IN":
      return !c.value.split(",").some((part) => compareEq(v, part.trim()));
    case "ISEMPTY":
      return v === "" || v == null || (Array.isArray(v) && v.length === 0);
    case "ISNOTEMPTY":
      return !(v === "" || v == null || (Array.isArray(v) && v.length === 0));
    case "LIKE":
      return compareLike(v, c.value);
    case "NOT LIKE":
      return !compareLike(v, c.value);
    case ">":
      return Number(v) > Number(c.value);
    case "<":
      return Number(v) < Number(c.value);
    case ">=":
      return Number(v) >= Number(c.value);
    case "<=":
      return Number(v) <= Number(c.value);
    default:
      // Unknown operator: log once, treat as false.
      // eslint-disable-next-line no-console
      console.warn(`[policy] unknown operator: ${c.oper}`);
      return false;
  }
}

/**
 * Conditions are a flat list connected by `or` flags. SN's semantics:
 * adjacent conditions with `or:true` form an OR group; otherwise AND.
 * Concretely: groups are runs of conditions separated by AND boundaries,
 * within each group conditions are OR'd. Final result ANDs the groups.
 */
export function evalConditions(state: FormState, conditions: PolicyCondition[]): boolean {
  if (!conditions || conditions.length === 0) return true;
  // Build groups: a new group starts on each non-or condition (except the first).
  let groupResult = evalCondition(state, conditions[0]);
  let allResult = true;
  for (let i = 1; i < conditions.length; i++) {
    const c = conditions[i];
    if (c.or) {
      groupResult = groupResult || evalCondition(state, c);
    } else {
      // close previous group, start new one
      allResult = allResult && groupResult;
      if (!allResult) {
        // short-circuit: still need to evaluate remaining or's? AND failed already.
      }
      groupResult = evalCondition(state, c);
    }
  }
  return allResult && groupResult;
}

function inverseBool(action: string | undefined): "true" | "false" | "ignore" {
  if (action === "true") return "false";
  if (action === "false") return "true";
  return "ignore";
}

function fieldNameForAction(state: FormState, ref: string): string | null {
  if (!ref) return null;
  const stripped = ref.startsWith("IO:") ? ref.slice(3) : ref;
  return state.idToName[stripped] ?? (state.fields[ref] ? ref : null);
}

export type PolicyApplyOptions = {
  /** When true, this is the initial run (no oldState exists) — used to gate `onload`. */
  isOnload?: boolean;
};

/**
 * Apply a single action through gForm. `direction` is "match" or "inverse".
 * In SN semantics, when conditions match: apply actions as-stated.
 * When conditions don't match AND policy.reverse=true: apply inverse of
 * visible/mandatory/disabled. `cleared`, `value`, `fieldMessage` only fire on match.
 */
function applyAction(
  state: FormState,
  gForm: GForm,
  action: PolicyAction,
  direction: "match" | "inverse"
): void {
  const targetName = fieldNameForAction(state, action.name);
  if (!targetName) return;

  if (direction === "match") {
    if (action.visible && action.visible !== "ignore") {
      gForm.setVisible(targetName, action.visible === "true");
    }
    if (action.mandatory && action.mandatory !== "ignore") {
      gForm.setMandatory(targetName, action.mandatory === "true");
    }
    if (action.disabled && action.disabled !== "ignore") {
      gForm.setDisabled(targetName, action.disabled === "true");
    }
    if (action.cleared === "true") {
      gForm.clearValue(targetName);
    }
    if (action.value && action.valueAction !== "" && action.valueAction != null) {
      gForm.setValue(targetName, action.value);
    } else if (action.value && !action.cleared) {
      // SN's spec: when valueAction is empty and value is set, no-op.
    }
    if (action.fieldMessage && action.fieldMessageType) {
      gForm.showFieldMsg(targetName, action.fieldMessage, action.fieldMessageType);
    }
  } else {
    // inverse: only flip visible/mandatory/disabled
    const inv = inverseBool(action.visible);
    if (inv !== "ignore") gForm.setVisible(targetName, inv === "true");
    const invM = inverseBool(action.mandatory);
    if (invM !== "ignore") gForm.setMandatory(targetName, invM === "true");
    const invD = inverseBool(action.disabled);
    if (invD !== "ignore") gForm.setDisabled(targetName, invD === "true");
  }
}

/**
 * Run all policies once. Caller should invoke this after every form change
 * (and once at load). The orchestrator handles batching.
 */
export function applyPolicies(
  state: FormState,
  gForm: GForm,
  policies: UIPolicy[],
  opts: PolicyApplyOptions = {}
): void {
  for (const p of policies) {
    if (opts.isOnload && p.onload === false) continue;
    const conds = p.conditions ?? [];
    const matched = evalConditions(state, conds);
    if (matched) {
      for (const a of p.actions ?? []) applyAction(state, gForm, a, "match");
    } else if (p.reverse) {
      for (const a of p.actions ?? []) applyAction(state, gForm, a, "inverse");
    }
  }
}
