import { describe, it, expect } from "vitest";
import { evalConditions, applyPolicies, type UIPolicy } from "../engine";
import { initFormState, formReducer, type FormState } from "../../formState";
import { buildGForm } from "../../gForm";
import type { CatalogVariable } from "../../types";

// Mirror the actual structure of our snapshot policies.
const vars: CatalogVariable[] = [
  { id: "trigger_id", name: "is_definition_reference", label: "Is reference?", type: 3, display_type: "Yes / No", mandatory: false, order: 0, help_text: null },
  { id: "ref_id", name: "reference_field", label: "Reference target", type: 8, display_type: "Reference", mandatory: false, order: 1, help_text: null },
  { id: "string_id", name: "string_field", label: "String value", type: 6, display_type: "Single Line Text", mandatory: false, order: 2, help_text: null },
];

function makeContext() {
  let state: FormState = initFormState(vars);
  const dispatch = (a: any) => { state = formReducer(state, a); };
  const gForm = buildGForm({ getState: () => state, dispatch });
  return { gForm, getState: () => state };
}

describe("evalConditions", () => {
  it("evaluates = operator against IO:<id>", () => {
    const { getState } = makeContext();
    const cond = [{ field: "IO:trigger_id", oper: "=", value: "yes", type: "radio" }];
    expect(evalConditions(getState(), cond)).toBe(false); // default empty
  });

  it("ANDs by default, ORs when 'or' flag set", () => {
    let state = initFormState(vars);
    state = formReducer(state, { type: "SET_VALUE", name: "is_definition_reference", value: "yes" });
    state = formReducer(state, { type: "SET_VALUE", name: "string_field", value: "no" });
    const conds = [
      { field: "IO:trigger_id", oper: "=", value: "yes", type: "radio" },
      { field: "IO:string_id", oper: "=", value: "yes", type: "string" }, // AND, second fails
    ];
    expect(evalConditions(state, conds)).toBe(false);
    const ors = [
      { field: "IO:trigger_id", oper: "=", value: "no", type: "radio" }, // false
      { field: "IO:string_id", oper: "=", value: "no", type: "string", or: true }, // OR, true
    ];
    expect(evalConditions(state, ors)).toBe(true);
  });

  it("ISEMPTY / ISNOTEMPTY", () => {
    let state = initFormState(vars);
    expect(evalConditions(state, [{ field: "IO:string_id", oper: "ISEMPTY", value: "", type: "string" }])).toBe(true);
    state = formReducer(state, { type: "SET_VALUE", name: "string_field", value: "x" });
    expect(evalConditions(state, [{ field: "IO:string_id", oper: "ISEMPTY", value: "", type: "string" }])).toBe(false);
    expect(evalConditions(state, [{ field: "IO:string_id", oper: "ISNOTEMPTY", value: "", type: "string" }])).toBe(true);
  });

  it("IN / NOT IN", () => {
    let state = initFormState(vars);
    state = formReducer(state, { type: "SET_VALUE", name: "string_field", value: "b" });
    expect(evalConditions(state, [{ field: "IO:string_id", oper: "IN", value: "a,b,c", type: "string" }])).toBe(true);
    expect(evalConditions(state, [{ field: "IO:string_id", oper: "NOT IN", value: "x,y", type: "string" }])).toBe(true);
  });
});

describe("applyPolicies", () => {
  it("matches: hides one field and shows+mandatory's another (real-shape policy)", () => {
    const { gForm, getState } = makeContext();
    // Trigger condition
    gForm.setValue("is_definition_reference", "yes");

    const policy: UIPolicy = {
      sys_id: "p1",
      reverse: true,
      onload: true,
      conditions: [{ field: "IO:trigger_id", oper: "=", value: "yes", type: "radio" }],
      actions: [
        { name: "IO:string_id", visible: "false", mandatory: "ignore", disabled: "ignore", cleared: "false" },
        { name: "IO:ref_id", visible: "true", mandatory: "true", disabled: "ignore", cleared: "false" },
      ],
    };
    applyPolicies(getState(), gForm, [policy]);
    expect(getState().fields.string_field.visible).toBe(false);
    expect(getState().fields.reference_field.visible).toBe(true);
    expect(getState().fields.reference_field.mandatory).toBe(true);
  });

  it("reverse=true: when conditions don't match, applies inverse of visible/mandatory/disabled", () => {
    const { gForm, getState } = makeContext();
    // trigger NOT set to yes
    gForm.setValue("is_definition_reference", "no");
    const policy: UIPolicy = {
      sys_id: "p2",
      reverse: true,
      onload: true,
      conditions: [{ field: "IO:trigger_id", oper: "=", value: "yes", type: "radio" }],
      actions: [
        { name: "IO:string_id", visible: "false", mandatory: "ignore", disabled: "ignore", cleared: "false" },
      ],
    };
    applyPolicies(getState(), gForm, [policy]);
    expect(getState().fields.string_field.visible).toBe(true); // inverted from false
  });

  it("reverse=false: when conditions don't match, leaves state alone", () => {
    const { gForm, getState } = makeContext();
    gForm.setValue("is_definition_reference", "no");
    const policy: UIPolicy = {
      sys_id: "p3",
      reverse: false,
      onload: true,
      conditions: [{ field: "IO:trigger_id", oper: "=", value: "yes", type: "radio" }],
      actions: [{ name: "IO:string_id", visible: "false", mandatory: "ignore", disabled: "ignore", cleared: "false" }],
    };
    applyPolicies(getState(), gForm, [policy]);
    expect(getState().fields.string_field.visible).toBe(true); // unchanged from default
  });

  it("'cleared:true' clears value when conditions match", () => {
    const { gForm, getState } = makeContext();
    gForm.setValue("is_definition_reference", "yes");
    gForm.setValue("string_field", "remove me");
    const policy: UIPolicy = {
      sys_id: "p4",
      onload: true,
      conditions: [{ field: "IO:trigger_id", oper: "=", value: "yes", type: "radio" }],
      actions: [{ name: "IO:string_id", visible: "ignore", mandatory: "ignore", disabled: "ignore", cleared: "true" }],
    };
    applyPolicies(getState(), gForm, [policy]);
    expect(getState().fields.string_field.value).toBe("");
  });
});
