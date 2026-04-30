import { useReducer, useMemo } from "react";
import type { CatalogVariable } from "./types";

export type FieldMessage = {
  type: "info" | "warning" | "error" | "success" | string;
  message: string;
};

export type ChoiceOption = { value: string; label: string };

export type FieldState = {
  value: unknown;
  visible: boolean;
  mandatory: boolean;
  readonly: boolean;
  disabled: boolean;
  /** present when overridden by g_form.addOption / removeOption / clearOptions */
  choices?: ChoiceOption[];
  messages: FieldMessage[];
  /** set by g_form.showErrorMessage / form-level required validation */
  validationError?: string;
};

export type FormMessage = FieldMessage;

export type FormState = {
  /** keyed by variable.name */
  fields: Record<string, FieldState>;
  /** id (sys_id of variable) → name lookup; policies refer to fields by id */
  idToName: Record<string, string>;
  /** name → id reverse lookup; useful for gForm helpers */
  nameToId: Record<string, string>;
  /** the original variable definitions, in form order */
  variables: CatalogVariable[];
  /** form-level messages (g_form.addFormMessage / addInfoMessage / etc) */
  formMessages: FormMessage[];
  /** disabled choices: name → set of choice values that are disabled */
  disabledChoices: Record<string, Set<string>>;
};

export type FormAction =
  | { type: "SET_VALUE"; name: string; value: unknown }
  | { type: "SET_VISIBLE"; name: string; visible: boolean }
  | { type: "SET_MANDATORY"; name: string; mandatory: boolean }
  | { type: "SET_READONLY"; name: string; readonly: boolean }
  | { type: "SET_DISABLED"; name: string; disabled: boolean }
  | { type: "CLEAR_VALUE"; name: string }
  | { type: "SHOW_FIELD_MSG"; name: string; message: string; msgType: string }
  | { type: "HIDE_FIELD_MSG"; name: string; all?: boolean }
  | { type: "ADD_OPTION"; name: string; option: ChoiceOption; index?: number }
  | { type: "REMOVE_OPTION"; name: string; value: string }
  | { type: "CLEAR_OPTIONS"; name: string }
  | { type: "SET_VALIDATION_ERROR"; name: string; error?: string }
  | { type: "BULK_SET"; updates: Array<{ name: string } & Partial<FieldState>> }
  | { type: "ADD_FORM_MSG"; message: string; msgType: string }
  | { type: "CLEAR_FORM_MSGS"; msgType?: string }
  | { type: "SET_CHOICE_DISABLED"; name: string; value: string; disabled: boolean }
  | { type: "SET_CHOICE_LABEL"; name: string; value: string; label: string };

function patchField(state: FormState, name: string, patch: Partial<FieldState>): FormState {
  const prev = state.fields[name];
  if (!prev) return state;
  return {
    ...state,
    fields: { ...state.fields, [name]: { ...prev, ...patch } },
  };
}

export function formReducer(state: FormState, action: FormAction): FormState {
  switch (action.type) {
    case "SET_VALUE":
      return patchField(state, action.name, { value: action.value });
    case "SET_VISIBLE":
      return patchField(state, action.name, { visible: action.visible });
    case "SET_MANDATORY":
      return patchField(state, action.name, { mandatory: action.mandatory });
    case "SET_READONLY":
      return patchField(state, action.name, { readonly: action.readonly });
    case "SET_DISABLED":
      return patchField(state, action.name, { disabled: action.disabled });
    case "CLEAR_VALUE":
      return patchField(state, action.name, { value: "" });
    case "SHOW_FIELD_MSG": {
      const prev = state.fields[action.name];
      if (!prev) return state;
      const next: FieldMessage = { type: action.msgType, message: action.message };
      return patchField(state, action.name, { messages: [...prev.messages, next] });
    }
    case "HIDE_FIELD_MSG": {
      const prev = state.fields[action.name];
      if (!prev) return state;
      return patchField(state, action.name, { messages: action.all ? [] : prev.messages.slice(0, -1) });
    }
    case "ADD_OPTION": {
      const prev = state.fields[action.name];
      if (!prev) return state;
      const baseChoices = prev.choices ?? state.variables.find((v) => v.name === action.name)?.choices ?? [];
      const next = [...baseChoices];
      if (typeof action.index === "number") {
        next.splice(action.index, 0, action.option);
      } else {
        next.push(action.option);
      }
      return patchField(state, action.name, { choices: next });
    }
    case "REMOVE_OPTION": {
      const prev = state.fields[action.name];
      if (!prev) return state;
      const baseChoices = prev.choices ?? state.variables.find((v) => v.name === action.name)?.choices ?? [];
      return patchField(state, action.name, {
        choices: baseChoices.filter((c) => c.value !== action.value),
      });
    }
    case "CLEAR_OPTIONS":
      return patchField(state, action.name, { choices: [] });
    case "SET_VALIDATION_ERROR":
      return patchField(state, action.name, { validationError: action.error });
    case "BULK_SET": {
      let next = state;
      for (const u of action.updates) {
        const { name, ...patch } = u;
        next = patchField(next, name, patch);
      }
      return next;
    }
    case "ADD_FORM_MSG":
      return {
        ...state,
        formMessages: [...state.formMessages, { type: action.msgType, message: action.message }],
      };
    case "CLEAR_FORM_MSGS":
      return {
        ...state,
        formMessages: action.msgType
          ? state.formMessages.filter((m) => m.type !== action.msgType)
          : [],
      };
    case "SET_CHOICE_DISABLED": {
      const set = new Set(state.disabledChoices[action.name] ?? []);
      if (action.disabled) set.add(action.value);
      else set.delete(action.value);
      return { ...state, disabledChoices: { ...state.disabledChoices, [action.name]: set } };
    }
    case "SET_CHOICE_LABEL": {
      const prev = state.fields[action.name];
      if (!prev) return state;
      const baseChoices =
        prev.choices ?? state.variables.find((v) => v.name === action.name)?.choices ?? [];
      const next = baseChoices.map((c) =>
        c.value === action.value ? { ...c, label: action.label } : c
      );
      return patchField(state, action.name, { choices: next });
    }
    default:
      return state;
  }
}

/**
 * The Catalog API nests variables under `Container Start.children`. UI policies,
 * client scripts, and form state all need to address every variable by its
 * `id` regardless of nesting, so we flatten the tree before initializing.
 *
 * Children are emitted in-order immediately after their container (preserving
 * the visual layout). Containers themselves are kept in the flattened list so
 * their sys_id/name remain addressable from policies.
 */
export function flattenVariables(variables: CatalogVariable[]): CatalogVariable[] {
  const out: CatalogVariable[] = [];
  function visit(vs: CatalogVariable[]) {
    for (const v of vs) {
      out.push(v);
      if (v.children && v.children.length > 0) visit(v.children);
    }
  }
  visit(variables);
  return out;
}

export function initFormState(variables: CatalogVariable[]): FormState {
  const fields: Record<string, FieldState> = {};
  const idToName: Record<string, string> = {};
  const nameToId: Record<string, string> = {};
  for (const v of variables) {
    const initialValue = (v.value as unknown) ?? v.default_value ?? "";
    fields[v.name] = {
      value: initialValue,
      visible: true,
      mandatory: !!v.mandatory,
      readonly: !!v.read_only,
      disabled: false,
      messages: [],
    };
    if (v.id) {
      idToName[v.id] = v.name;
      nameToId[v.name] = v.id;
    }
  }
  return { fields, idToName, nameToId, variables, formMessages: [], disabledChoices: {} };
}

export function useFormState(variables: CatalogVariable[]) {
  const initial = useMemo(() => initFormState(variables), [variables]);
  const [state, dispatch] = useReducer(formReducer, initial);
  return { state, dispatch };
}

/** Look up a field by either `name` or `IO:<id>` (UI-policy form). Returns null if unknown. */
export function resolveFieldName(state: FormState, ref: string): string | null {
  if (!ref) return null;
  if (state.fields[ref]) return ref;
  const stripped = ref.startsWith("IO:") ? ref.slice(3) : ref;
  return state.idToName[stripped] ?? null;
}
