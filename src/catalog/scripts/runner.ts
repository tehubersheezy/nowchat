/**
 * Client script runner.
 *
 * Each catalog client script has shape:
 *   {
 *     type: "onLoad" | "onChange" | "onSubmit",
 *     fieldName: "IO:<id>"   // onChange only
 *     script: "function onLoad() {...}"  (or onChange/onSubmit)
 *   }
 *
 * We compile each script via `new Function`, binding `g_form` and a few SN
 * globals (g_user, g_scratchpad, GlideAjax) into its scope. The script's
 * top-level function is extracted and called with the appropriate arguments.
 *
 * Sandbox note: this is `new Function`-based, NOT a sealed sandbox. Catalog
 * scripts come from the configured ServiceNow instance, which is trusted in
 * the same sense the SN portal trusts them. For untrusted-source scripts you
 * would need a real sandbox (Worker/iframe).
 */

import type { GForm } from "../gForm";
import type { FormState } from "../formState";

export type ClientScript = {
  type: "onLoad" | "onChange" | "onSubmit" | string;
  fieldName?: string; // "IO:<id>" — only for onChange
  script: string;
  appliesTo?: string;
  ui_type?: string;
  variable_set?: string;
  condition?: string;
  sys_id?: string;
};

export type ScriptGlobals = {
  g_form: GForm;
  g_user: GUserStub;
  g_scratchpad: Record<string, unknown>;
  GlideAjax: typeof GlideAjaxStub;
  console: typeof console;
  alert: (msg?: unknown) => void;
};

type GUserStub = {
  userID: string;
  userName: string;
  firstName: string;
  lastName: string;
  hasRole: (role: string) => boolean;
  hasRoleExactly: (role: string) => boolean;
  hasRoleFromList: (csv: string) => boolean;
};

const defaultUser: GUserStub = {
  userID: "",
  userName: "anonymous",
  firstName: "",
  lastName: "",
  hasRole: () => false,
  hasRoleExactly: () => false,
  hasRoleFromList: () => false,
};

class GlideAjaxStub {
  private params: Record<string, string> = {};
  constructor(private name: string) {
    this.params["sysparm_processor"] = name;
  }
  addParam(key: string, val: string) {
    this.params[key] = val;
  }
  getXML(callback: (resp: { responseXML: { getElementsByTagName: () => never[] } }) => void) {
    // eslint-disable-next-line no-console
    console.warn(`[g_form] GlideAjax(${this.name}).getXML stubbed; callback receives empty response.`);
    queueMicrotask(() =>
      callback({ responseXML: { getElementsByTagName: () => [] } })
    );
  }
  getXMLAnswer(callback: (answer: string) => void) {
    queueMicrotask(() => callback(""));
  }
  getXMLWait() {
    return { responseXML: { getElementsByTagName: () => [] } };
  }
}

export type CompiledScript = {
  type: "onLoad" | "onChange" | "onSubmit";
  fieldName?: string;
  /** Variable name (resolved from IO:<id>) — onChange only */
  resolvedFieldName?: string;
  source: ClientScript;
  invoke: (args: unknown[], globals: ScriptGlobals) => unknown;
};

/**
 * Compile a single client script. The compiled function takes the standard
 * args plus a globals bag. Internally it executes the script body and then
 * invokes whichever named function (onLoad/onChange/onSubmit) the body defined.
 */
export function compileScript(s: ClientScript): CompiledScript | null {
  const type = s.type as CompiledScript["type"];
  if (!s.script || (type !== "onLoad" && type !== "onChange" && type !== "onSubmit")) {
    return null;
  }
  const wrappedSource = `
${s.script}
return (typeof onLoad === "function" ? onLoad : (typeof onChange === "function" ? onChange : (typeof onSubmit === "function" ? onSubmit : null)));
`;
  let factory: (...g: unknown[]) => ((...a: unknown[]) => unknown) | null;
  try {
    factory = new Function(
      "g_form",
      "g_user",
      "g_scratchpad",
      "GlideAjax",
      "console",
      "alert",
      wrappedSource
    ) as typeof factory;
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn(`[script] failed to compile (${type}):`, e);
    return null;
  }
  return {
    type,
    fieldName: s.fieldName,
    source: s,
    invoke(args, globals) {
      const fn = factory(
        globals.g_form,
        globals.g_user,
        globals.g_scratchpad,
        globals.GlideAjax,
        globals.console,
        globals.alert
      );
      if (typeof fn !== "function") return undefined;
      try {
        return fn(...args);
      } catch (e) {
        // eslint-disable-next-line no-console
        console.warn(`[script] runtime error (${type}):`, e);
        return undefined;
      }
    },
  };
}

/** Resolve `IO:<id>` fieldName into a variable name using the form state. */
export function resolveScriptFieldName(state: FormState, ref?: string): string | undefined {
  if (!ref) return undefined;
  const stripped = ref.startsWith("IO:") ? ref.slice(3) : ref;
  return state.idToName[stripped] ?? (state.fields[ref] ? ref : undefined);
}

export function compileAllScripts(scripts: ClientScript[], state: FormState): CompiledScript[] {
  const compiled: CompiledScript[] = [];
  for (const s of scripts) {
    const c = compileScript(s);
    if (!c) continue;
    if (c.type === "onChange") {
      c.resolvedFieldName = resolveScriptFieldName(state, c.fieldName);
    }
    compiled.push(c);
  }
  return compiled;
}

/** Make a globals bag bound to the given gForm. Includes g_user/GlideAjax stubs. */
export function makeScriptGlobals(gForm: GForm, user: GUserStub = defaultUser): ScriptGlobals {
  return {
    g_form: gForm,
    g_user: user,
    g_scratchpad: {},
    GlideAjax: GlideAjaxStub,
    console,
    alert: (msg) => {
      // eslint-disable-next-line no-console
      console.log(`[script alert] ${String(msg)}`);
    },
  };
}

/** Run all onLoad scripts. */
export function runOnLoad(compiled: CompiledScript[], globals: ScriptGlobals): void {
  for (const c of compiled) {
    if (c.type === "onLoad") c.invoke([], globals);
  }
}

/**
 * Run onChange scripts whose fieldName matches the changed variable.
 * Standard SN signature: onChange(control, oldValue, newValue, isLoading).
 */
export function runOnChange(
  compiled: CompiledScript[],
  globals: ScriptGlobals,
  changedField: string,
  oldValue: unknown,
  newValue: unknown,
  isLoading = false
): void {
  for (const c of compiled) {
    if (c.type !== "onChange") continue;
    if (c.resolvedFieldName !== changedField) continue;
    const control = globals.g_form.getControl(changedField);
    c.invoke([control, oldValue, newValue, isLoading], globals);
  }
}

/**
 * Run onSubmit scripts. Each may return false to cancel; if any returns false,
 * this function returns false (and stops calling further onSubmit scripts).
 */
export function runOnSubmit(compiled: CompiledScript[], globals: ScriptGlobals): boolean {
  for (const c of compiled) {
    if (c.type !== "onSubmit") continue;
    const result = c.invoke([], globals);
    if (result === false) return false;
  }
  return true;
}
