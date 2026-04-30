/**
 * g_form facade — implements the GlideForm client API surface against our
 * FormState reducer. Both UI policies and client scripts route through this
 * single object so their effects compose.
 *
 * Method coverage:
 *   - Tier A (used by real catalog scripts): real implementations.
 *   - Tier B (rare but trivial): real implementations.
 *   - Tier C (catalog-not-supported per ServiceNow docs, e.g. annotations,
 *     related lists, sections, decorations): safe stubs that warn once and
 *     never throw, so legacy scripts that call them keep running.
 */

import type { ChoiceOption, FormState, FormAction } from "./formState";
import { resolveFieldName } from "./formState";
import type { CatalogVariable } from "./types";

type Dispatch = (a: FormAction) => void;

/** Stable proxy that always reads the latest state via a getter. */
export type GFormDeps = {
  getState: () => FormState;
  dispatch: Dispatch;
  /** form-level addInfo/addError messages live for ~4s by SN convention; we just keep them visible. */
  navigationStub?: Partial<NavigationStub>;
};

type NavigationStub = {
  open(url: string): void;
  openPopup(url: string, name?: string, features?: string): void;
};

const warned = new Set<string>();
function warnOnce(method: string, note = "not supported in this catalog renderer") {
  if (warned.has(method)) return;
  warned.add(method);
  // eslint-disable-next-line no-console
  console.warn(`[g_form] ${method}: ${note}. Call ignored.`);
}

function resolve(state: FormState, ref: string): string | null {
  return resolveFieldName(state, ref);
}

function fieldOf(state: FormState, ref: string) {
  const name = resolve(state, ref);
  return name ? { name, field: state.fields[name] } : null;
}

function variableOf(state: FormState, name: string): CatalogVariable | undefined {
  return state.variables.find((v) => v.name === name);
}

function effectiveChoices(state: FormState, name: string): ChoiceOption[] {
  const f = state.fields[name];
  if (f?.choices) return f.choices;
  return variableOf(state, name)?.choices ?? [];
}

/** Build a g_form object bound to the given state-getter and dispatcher. */
export function buildGForm(deps: GFormDeps) {
  const { getState, dispatch } = deps;

  const gForm = {
    // ──── Tier A: value access ────
    getValue(fieldName: string): string {
      const r = fieldOf(getState(), fieldName);
      const v = r?.field?.value ?? "";
      return v == null ? "" : String(v);
    },

    setValue(fieldName: string, value: unknown, _displayValue?: unknown): void {
      const r = fieldOf(getState(), fieldName);
      if (!r) return warnOnce(`setValue(${fieldName})`, "no such field");
      // Display value is informational only — we don't track it separately for v2.
      dispatch({ type: "SET_VALUE", name: r.name, value: Array.isArray(value) ? value.join(",") : value });
    },

    getDisplayValue(fieldName: string): string {
      // For non-reference fields, display value == value. References we'd need
      // to look up the cached label — for now this is best-effort.
      return gForm.getValue(fieldName);
    },

    getDisplayBox(fieldName: string): { value: string } {
      // Core-UI shape; return an object with a `.value` so common patterns work.
      return { value: gForm.getDisplayValue(fieldName) };
    },

    clearValue(fieldName: string): void {
      const r = fieldOf(getState(), fieldName);
      if (!r) return warnOnce(`clearValue(${fieldName})`, "no such field");
      dispatch({ type: "CLEAR_VALUE", name: r.name });
    },

    getBooleanValue(fieldName: string): boolean {
      const v = gForm.getValue(fieldName);
      if (v === "" || v === "false" || v === "no" || v === "0") return false;
      return true;
    },

    getDecimalValue(fieldName: string): string {
      const v = gForm.getValue(fieldName);
      const n = Number(v);
      return Number.isFinite(n) ? String(n) : "";
    },

    getIntValue(fieldName: string): number {
      const v = gForm.getValue(fieldName);
      const n = parseInt(v, 10);
      return Number.isFinite(n) ? n : 0;
    },

    getReference(_fieldName: string, callBack?: (rec: unknown) => void): unknown {
      // We don't have a GlideRecord. Provide a minimal shape with getValue() so
      // common calls like `ref.getValue('vip')` don't throw; values always "".
      const stub = {
        getValue: (_f: string) => "",
        getDisplayValue: () => "",
      };
      if (callBack) {
        // Defer to next tick to mimic async behavior.
        queueMicrotask(() => callBack(stub));
      }
      return stub;
    },

    getLabelOf(fieldName: string): string {
      const v = variableOf(getState(), fieldName);
      return v?.label ?? "";
    },

    // ──── Tier A: visibility / mandatory / readonly ────
    setVisible(fieldName: string, display: boolean): void {
      const r = fieldOf(getState(), fieldName);
      if (!r) return warnOnce(`setVisible(${fieldName})`, "no such field");
      dispatch({ type: "SET_VISIBLE", name: r.name, visible: !!display });
    },

    setDisplay(fieldName: string, display: boolean): void {
      gForm.setVisible(fieldName, display);
    },

    isVisible(fieldName: string): boolean {
      return !!fieldOf(getState(), fieldName)?.field?.visible;
    },

    setMandatory(fieldName: string, mandatory: boolean): void {
      const r = fieldOf(getState(), fieldName);
      if (!r) return warnOnce(`setMandatory(${fieldName})`, "no such field");
      dispatch({ type: "SET_MANDATORY", name: r.name, mandatory: !!mandatory });
    },

    isMandatory(fieldName: string): boolean {
      return !!fieldOf(getState(), fieldName)?.field?.mandatory;
    },

    setReadOnly(fieldName: string, readOnly: boolean): void {
      const r = fieldOf(getState(), fieldName);
      if (!r) return warnOnce(`setReadOnly(${fieldName})`, "no such field");
      dispatch({ type: "SET_READONLY", name: r.name, readonly: !!readOnly });
    },

    setDisabled(fieldName: string, disable: boolean): void {
      const r = fieldOf(getState(), fieldName);
      if (!r) return warnOnce(`setDisabled(${fieldName})`, "no such field");
      dispatch({ type: "SET_DISABLED", name: r.name, disabled: !!disable });
    },

    isEditableField(fieldName: string): boolean {
      const f = fieldOf(getState(), fieldName)?.field;
      return !!f && !f.readonly && !f.disabled;
    },

    // ──── Tier A: choice options ────
    addOption(fieldName: string, choiceValue: string, choiceLabel: string, idx?: number): void {
      const r = fieldOf(getState(), fieldName);
      if (!r) return warnOnce(`addOption(${fieldName})`, "no such field");
      dispatch({
        type: "ADD_OPTION",
        name: r.name,
        option: { value: String(choiceValue), label: String(choiceLabel) },
        index: idx,
      });
    },

    removeOption(fieldName: string, choiceValue: string): void {
      const r = fieldOf(getState(), fieldName);
      if (!r) return warnOnce(`removeOption(${fieldName})`, "no such field");
      dispatch({ type: "REMOVE_OPTION", name: r.name, value: String(choiceValue) });
    },

    clearOptions(fieldName: string): void {
      const r = fieldOf(getState(), fieldName);
      if (!r) return warnOnce(`clearOptions(${fieldName})`, "no such field");
      dispatch({ type: "CLEAR_OPTIONS", name: r.name });
    },

    enableChoice(fieldName: string, choiceValue: string): boolean {
      const r = fieldOf(getState(), fieldName);
      if (!r) return false;
      dispatch({ type: "SET_CHOICE_DISABLED", name: r.name, value: String(choiceValue), disabled: false });
      return true;
    },

    disableChoice(fieldName: string, choiceValue: string): boolean {
      const r = fieldOf(getState(), fieldName);
      if (!r) return false;
      dispatch({ type: "SET_CHOICE_DISABLED", name: r.name, value: String(choiceValue), disabled: true });
      return true;
    },

    getChoice(fieldName: string, choiceValue: string) {
      const state = getState();
      const r = fieldOf(state, fieldName);
      if (!r) return null;
      const choices = effectiveChoices(state, r.name);
      const idx = choices.findIndex((c) => c.value === String(choiceValue));
      if (idx < 0) return null;
      const c = choices[idx];
      const disabled = state.disabledChoices[r.name]?.has(c.value) ?? false;
      return { label: c.label, value: c.value, disabled, index: idx };
    },

    getOption(fieldName: string, choiceValue: string) {
      // SN docs return an HTMLElement; we return a simple object with .text
      // since real scripts mostly access .text or .value on the result.
      const c = gForm.getChoice(fieldName, choiceValue);
      if (!c) return null;
      return { text: c.label, value: c.value };
    },

    getOptions(fieldName: string) {
      const state = getState();
      const r = fieldOf(state, fieldName);
      if (!r) return null;
      const choices = effectiveChoices(state, r.name);
      const arr = choices.map((c) => ({ value: c.value, displayValue: c.label })) as Array<{
        value: string;
        displayValue: string;
      }> & { getAvailable?: (term?: string) => Promise<Array<{ value: string; displayValue: string }>> };
      arr.getAvailable = async (term?: string) =>
        term ? arr.filter((o) => o.displayValue.toLowerCase().includes(term.toLowerCase())) : arr.slice();
      return arr;
    },

    setChoiceLabel(fieldName: string, choiceValue: string, newLabel: string): boolean {
      const r = fieldOf(getState(), fieldName);
      if (!r) return false;
      dispatch({ type: "SET_CHOICE_LABEL", name: r.name, value: String(choiceValue), label: String(newLabel) });
      return true;
    },

    // ──── Tier A: messages ────
    showFieldMsg(fieldName: string, message: string, type = "info", _scrollForm?: boolean): void {
      const r = fieldOf(getState(), fieldName);
      if (!r) return warnOnce(`showFieldMsg(${fieldName})`, "no such field");
      dispatch({ type: "SHOW_FIELD_MSG", name: r.name, message, msgType: type });
    },

    showErrorBox(fieldName: string, message: string, _scrollForm?: boolean): void {
      gForm.showFieldMsg(fieldName, message, "error");
    },

    hideFieldMsg(fieldName: string, clearAll = false): void {
      const r = fieldOf(getState(), fieldName);
      if (!r) return;
      dispatch({ type: "HIDE_FIELD_MSG", name: r.name, all: !!clearAll });
    },

    hideErrorBox(fieldName: string): void {
      gForm.hideFieldMsg(fieldName, true);
    },

    hideAllFieldMsgs(_type?: string): void {
      const state = getState();
      for (const name of Object.keys(state.fields)) {
        dispatch({ type: "HIDE_FIELD_MSG", name, all: true });
      }
    },

    addFormMessage(message: string, type = "info", _options?: unknown): void {
      dispatch({ type: "ADD_FORM_MSG", message, msgType: type });
    },

    addInfoMessage(message: string): void {
      dispatch({ type: "ADD_FORM_MSG", message, msgType: "info" });
    },
    addErrorMessage(message: string): void {
      dispatch({ type: "ADD_FORM_MSG", message, msgType: "error" });
    },
    addSuccessMessage(message: string): void {
      dispatch({ type: "ADD_FORM_MSG", message, msgType: "success" });
    },
    addLowMessage(message: string): void {
      dispatch({ type: "ADD_FORM_MSG", message, msgType: "info" });
    },
    addModerateMessage(message: string): void {
      dispatch({ type: "ADD_FORM_MSG", message, msgType: "warning" });
    },
    addHighMessage(message: string): void {
      dispatch({ type: "ADD_FORM_MSG", message, msgType: "warning" });
    },

    clearMessages(): void {
      dispatch({ type: "CLEAR_FORM_MSGS" });
    },
    clearAllFormMessages(): void {
      dispatch({ type: "CLEAR_FORM_MSGS" });
    },
    clearFormMessages(type: string): void {
      dispatch({ type: "CLEAR_FORM_MSGS", msgType: type });
    },

    // ──── Form-level + record-level ────
    isNewRecord(): boolean {
      return true;
    },
    isLiveUpdating(): boolean {
      return false;
    },
    getActionName(): string {
      return "submit";
    },
    getUniqueValue(): string {
      return "";
    },
    getTableName(): string {
      return "sc_cart_item";
    },

    // ──── Tier C: catalog-not-supported / DOM-ish ────
    getControl(fieldName: string) {
      // Real scripts sometimes do `g_form.getControl('x').value = 'y'` or
      // `.style.display = 'none'`. We return a Proxy that translates writes
      // to dispatch(SET_VALUE) and otherwise no-ops. Reads return strings.
      const r = fieldOf(getState(), fieldName);
      if (!r) {
        warnOnce(`getControl(${fieldName})`, "no such field");
      }
      const target: { value: string; style: Record<string, unknown>; disabled: boolean } = {
        value: r ? gForm.getValue(r.name) : "",
        style: {},
        disabled: r ? !!r.field?.disabled : false,
      };
      return new Proxy(target, {
        get(t, prop: string) {
          if (prop === "value") return r ? gForm.getValue(r.name) : "";
          if (prop === "disabled") return r ? !!getState().fields[r.name]?.disabled : false;
          return (t as any)[prop];
        },
        set(t, prop: string, val: unknown) {
          if (prop === "value" && r) {
            gForm.setValue(r.name, val);
            return true;
          }
          if (prop === "disabled" && r) {
            gForm.setDisabled(r.name, !!val);
            return true;
          }
          (t as any)[prop] = val;
          return true;
        },
      });
    },

    getElement(_id: string) {
      warnOnce("getElement");
      return null;
    },
    getFormElement() {
      warnOnce("getFormElement");
      return null;
    },
    getHelpTextControl(_n: string) {
      warnOnce("getHelpTextControl");
      return null;
    },

    // Sections / related lists / annotations / template bar / decorations:
    // catalog-not-supported per docs. Stub safely.
    getSectionNames: () => { warnOnce("getSectionNames"); return [] as string[]; },
    getSections: () => { warnOnce("getSections"); return [] as unknown[]; },
    isSectionVisible: () => { warnOnce("isSectionVisible"); return true; },
    setSectionDisplay: () => { warnOnce("setSectionDisplay"); return true; },
    getRelatedListNames: () => { warnOnce("getRelatedListNames"); return [] as string[]; },
    showRelatedList: () => warnOnce("showRelatedList"),
    hideRelatedList: () => warnOnce("hideRelatedList"),
    showRelatedLists: () => warnOnce("showRelatedLists"),
    hideRelatedLists: () => warnOnce("hideRelatedLists"),
    showRelatedLinks: () => warnOnce("showRelatedLinks"),
    hideRelatedLinks: () => warnOnce("hideRelatedLinks"),
    setRelatedLinksDisplay: () => warnOnce("setRelatedLinksDisplay"),
    showTemplateBar: () => warnOnce("showTemplateBar"),
    hideTemplateBar: () => warnOnce("hideTemplateBar"),
    showAnnotation: () => warnOnce("showAnnotation"),
    hideAnnotation: () => warnOnce("hideAnnotation"),
    toggleAnnotations: () => warnOnce("toggleAnnotations"),
    getAnnotations: () => { warnOnce("getAnnotations"); return [] as unknown[]; },
    getAnnotationByName: () => { warnOnce("getAnnotationByName"); return null; },
    addDecoration: () => warnOnce("addDecoration"),
    removeDecoration: () => warnOnce("removeDecoration"),
    setLabelOf: () => warnOnce("setLabelOf"),
    flash: () => warnOnce("flash"),
    enableAttachments: () => warnOnce("enableAttachments"),
    disableAttachments: () => warnOnce("disableAttachments"),
    refreshSlushbucket: () => warnOnce("refreshSlushbucket"),
    setVariablesReadOnly: () => warnOnce("setVariablesReadOnly"),

    // Submit/save are handled by our form orchestrator; expose them as no-ops
    // so scripts that programmatically submit get a predictable response.
    save: () => warnOnce("save", "use the form's Submit button instead"),
    submit: () => warnOnce("submit", "use the form's Submit button instead"),

    // User-change listener — we wire this through the orchestrator if any
    // script registers a handler. Returns an unregister fn.
    onUserChangeValue: (_fn: (name: string, oldV: unknown, newV: unknown) => void) => {
      // No-op for v2; structure is here so we can wire through if needed.
      return () => {};
    },
  };

  return gForm;
}

export type GForm = ReturnType<typeof buildGForm>;
