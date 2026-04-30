import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { fetchItem } from "./api";
import { submit, buildSubmitPayload } from "./submit";
import { resolveVariableComponent } from "./variables/registry";
import {
  flattenVariables,
  formReducer,
  initFormState,
  type FormState,
  type FormAction,
} from "./formState";
import { buildGForm } from "./gForm";
import { applyPolicies, type UIPolicy } from "./policy/engine";
import {
  compileAllScripts,
  makeScriptGlobals,
  resolveScriptFieldName,
  runOnChange,
  runOnLoad,
  runOnSubmit,
  type CompiledScript,
} from "./scripts/runner";
import type { CatalogItem, CatalogVariable, SubmitResult } from "./types";

type Props = {
  sysId: string;
  onSubmitted?: (result: SubmitResult) => void;
};

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; item: CatalogItem };

type SubmitState =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "success"; result: SubmitResult }
  | { kind: "error"; message: string };

export default function CatalogItemForm({ sysId, onSubmitted }: Props) {
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    fetchItem(sysId)
      .then((item) => !cancelled && setState({ status: "ready", item }))
      .catch((e) => !cancelled && setState({ status: "error", message: String(e) }));
    return () => {
      cancelled = true;
    };
  }, [sysId]);

  if (state.status === "loading")
    return <div className="p-4 text-sm text-gray-500">Loading catalog item…</div>;

  if (state.status === "error")
    return (
      <div className="p-4 border border-red-300 bg-red-50 rounded text-sm text-red-800">
        Failed to load catalog item: {state.message}
      </div>
    );

  return <ReadyForm item={state.item} onDone={onSubmitted} />;
}

function ReadyForm({ item, onDone }: { item: CatalogItem; onDone?: (r: SubmitResult) => void }) {
  // The Catalog API nests variables under Container Start.children. Sort the
  // top-level array (containers/standalone) but preserve nested order inside
  // each container. The flat list (used by FormState, policies, scripts) is
  // built by recursively walking the tree.
  const treeVars = useMemo(
    () => [...item.variables].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [item.variables]
  );
  const flatVars = useMemo(() => flattenVariables(treeVars), [treeVars]);
  const policies = useMemo<UIPolicy[]>(
    () => ((item.ui_policy ?? []) as UIPolicy[]).filter(Boolean),
    [item.ui_policy]
  );

  // FormState reducer + a ref to the latest state so gForm.getState() never
  // closes over a stale snapshot.
  const initial = useMemo(() => initFormState(flatVars), [flatVars]);
  const [formState, dispatchRaw] = useReducer(formReducer, initial);
  const stateRef = useRef<FormState>(formState);
  stateRef.current = formState;

  // gForm + ScriptEngine globals (stable across renders).
  const gForm = useMemo(
    () =>
      buildGForm({
        getState: () => stateRef.current,
        dispatch: (a: FormAction) => dispatchRaw(a),
      }),
    []
  );
  const globals = useMemo(() => makeScriptGlobals(gForm), [gForm]);

  // Compile client scripts once per item.
  const compiledScripts = useMemo<CompiledScript[]>(() => {
    const scripts = collectClientScripts(item);
    return compileAllScripts(scripts, formState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item]);

  // Tracking which onChange scripts to fire: build a map of resolved fieldName.
  // Use the latest state at fire time to resolve, in case fields ever change.
  const resolveOnChangeField = (script: CompiledScript) =>
    script.resolvedFieldName ?? resolveScriptFieldName(stateRef.current, script.fieldName);

  // Run onLoad once after first policy pass.
  const onLoadRanRef = useRef(false);
  useEffect(() => {
    if (onLoadRanRef.current) return;
    onLoadRanRef.current = true;
    // Initial policy pass (with onload semantics).
    applyPolicies(stateRef.current, gForm, policies, { isOnload: true });
    // Then onLoad scripts.
    runOnLoad(compiledScripts, globals);
  }, [gForm, compiledScripts, globals, policies]);

  // Watch field values — when any value changes, re-run policies + relevant
  // onChange scripts. We track the previous values via a ref to compute deltas.
  const prevValuesRef = useRef<Record<string, unknown>>(
    Object.fromEntries(
      Object.entries(formState.fields).map(([n, f]) => [n, f.value])
    )
  );
  useEffect(() => {
    const prev = prevValuesRef.current;
    const next: Record<string, unknown> = {};
    const changed: Array<{ name: string; oldV: unknown; newV: unknown }> = [];
    for (const [name, field] of Object.entries(formState.fields)) {
      next[name] = field.value;
      if (!Object.is(prev[name], field.value)) {
        changed.push({ name, oldV: prev[name], newV: field.value });
      }
    }
    prevValuesRef.current = next;

    if (changed.length === 0) return;

    // Re-evaluate policies after every change.
    applyPolicies(stateRef.current, gForm, policies, { isOnload: false });

    // Fire onChange scripts for each changed field.
    for (const { name, oldV, newV } of changed) {
      for (const s of compiledScripts) {
        if (s.type !== "onChange") continue;
        if (resolveOnChangeField(s) !== name) continue;
        runOnChange(compiledScripts, globals, name, oldV, newV, false);
        break; // runOnChange iterates compiled scripts internally; calling once is enough
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formState.fields]);

  // ── submit ──
  const [submitState, setSubmitState] = useState<SubmitState>({ kind: "idle" });

  if (submitState.kind === "success") {
    return (
      <div className="p-4 border border-emerald-300 bg-emerald-50 rounded">
        <h3 className="font-semibold text-emerald-900">Request submitted</h3>
        <p className="text-sm text-emerald-800 mt-1">
          Request number: <span className="font-mono">{submitState.result.request_number}</span>
        </p>
      </div>
    );
  }

  function validate(): boolean {
    let ok = true;
    for (const v of flatVars) {
      const f = formState.fields[v.name];
      if (!f) continue;
      const isMandatory = f.mandatory && f.visible;
      const empty =
        f.value === "" || f.value == null || (Array.isArray(f.value) && f.value.length === 0);
      if (isMandatory && empty) {
        dispatchRaw({ type: "SET_VALIDATION_ERROR", name: v.name, error: `${v.label} is required` });
        ok = false;
      } else if (f.validationError) {
        dispatchRaw({ type: "SET_VALIDATION_ERROR", name: v.name, error: undefined });
      }
    }
    return ok;
  }

  function buildValuesForSubmit(): Record<string, unknown> {
    const values: Record<string, unknown> = {};
    for (const [name, f] of Object.entries(formState.fields)) values[name] = f.value;
    return buildSubmitPayload(flatVars, values);
  }

  return (
    <form
      className="p-4 max-w-2xl"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (!validate()) return;
        if (!runOnSubmit(compiledScripts, globals)) return;
        setSubmitState({ kind: "submitting" });
        try {
          const result = await submit(item.sys_id, flatVars, buildValuesForSubmit());
          setSubmitState({ kind: "success", result });
          onDone?.(result);
        } catch (err) {
          setSubmitState({ kind: "error", message: String(err) });
        }
      }}
    >
      <header className="mb-4">
        <h2 className="text-lg font-semibold text-gray-900">{item.name}</h2>
        {item.short_description && (
          <p className="text-sm text-gray-600 mt-0.5">{item.short_description}</p>
        )}
      </header>

      {/* form-level messages */}
      {formState.formMessages.length > 0 && (
        <div className="mb-3 space-y-1">
          {formState.formMessages.map((m, i) => (
            <div
              key={i}
              className={
                "text-sm rounded p-2 border " +
                (m.type === "error"
                  ? "bg-red-50 border-red-300 text-red-800"
                  : m.type === "warning"
                    ? "bg-amber-50 border-amber-300 text-amber-900"
                    : m.type === "success"
                      ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                      : "bg-blue-50 border-blue-300 text-blue-900")
              }
            >
              {m.message}
            </div>
          ))}
        </div>
      )}

      <VariableTree
        variables={treeVars}
        formState={formState}
        onChange={(name, value) => dispatchRaw({ type: "SET_VALUE", name, value })}
      />



      {submitState.kind === "error" && (
        <div className="my-3 p-2 border border-red-300 bg-red-50 rounded text-sm text-red-800">
          {submitState.message}
        </div>
      )}

      <button
        type="submit"
        className="mt-4 inline-flex items-center rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:bg-gray-400"
        disabled={submitState.kind === "submitting"}
      >
        {submitState.kind === "submitting" ? "Submitting…" : "Submit"}
      </button>
    </form>
  );
}

/**
 * Renders the variable tree with proper container nesting. Container Start
 * variables get rendered as fieldset-like sections that contain their
 * children. Visibility is read from FormState (not from the static variable
 * definition) so policies/scripts can hide whole containers.
 */
function VariableTree({
  variables,
  formState,
  onChange,
}: {
  variables: CatalogVariable[];
  formState: FormState;
  onChange: (name: string, value: unknown) => void;
}) {
  return (
    <>
      {variables.map((v) => (
        <VariableNode key={v.id || v.name} variable={v} formState={formState} onChange={onChange} />
      ))}
    </>
  );
}

function VariableNode({
  variable: v,
  formState,
  onChange,
}: {
  variable: CatalogVariable;
  formState: FormState;
  onChange: (name: string, value: unknown) => void;
}) {
  const f = formState.fields[v.name];

  // Containers: render the section header, then recursively render children
  // inside a styled wrapper.
  if (v.display_type === "Container Start") {
    if (f && !f.visible) return null;
    const children = v.children ?? [];
    return (
      <fieldset className="mt-5 rounded border border-gray-200 bg-gray-50/40">
        <legend className="px-2 mx-2 text-xs font-semibold uppercase tracking-wide text-gray-700">
          {v.label}
        </legend>
        {v.help_text && <p className="text-xs text-gray-500 px-3 -mt-1">{v.help_text}</p>}
        <div className="px-3 pb-3">
          <VariableTree variables={children} formState={formState} onChange={onChange} />
        </div>
      </fieldset>
    );
  }

  if (!f || !f.visible) return null;

  const Comp = resolveVariableComponent(v.display_type);
  // Merge per-choice disabled state from the disableChoice/enableChoice
  // g_form calls into the choices the component sees, so individual options
  // can render as disabled without each component knowing about FormState.
  const baseChoices = f.choices ?? v.choices ?? [];
  const disabledSet = formState.disabledChoices[v.name];
  const effectiveChoices = disabledSet
    ? baseChoices.map((c) => (disabledSet.has(c.value) ? { ...c, disabled: true } : c))
    : baseChoices;
  const effective: CatalogVariable = {
    ...v,
    mandatory: f.mandatory,
    read_only: f.readonly || f.disabled,
    choices: effectiveChoices,
  };
  const fieldErr = f.validationError ?? f.messages.find((m) => m.type === "error")?.message;
  return (
    <div>
      <Comp
        variable={effective}
        value={f.value}
        onChange={(value) => onChange(v.name, value)}
        error={fieldErr}
      />
      {f.messages
        .filter((m) => m.type !== "error" || !f.validationError)
        .map((m, i) => (
          <p
            key={i}
            className={
              "text-xs mt-1 " +
              (m.type === "warning"
                ? "text-amber-800"
                : m.type === "info"
                  ? "text-blue-700"
                  : "text-gray-600")
            }
          >
            {m.message}
          </p>
        ))}
    </div>
  );
}

/** Flatten the item's client_script object/array into a single list of scripts. */
function collectClientScripts(item: CatalogItem): Array<{
  type: string;
  fieldName?: string;
  script: string;
  appliesTo?: string;
  ui_type?: string;
  variable_set?: string;
  condition?: string;
  sys_id?: string;
}> {
  const cs: any = item.client_script;
  if (!cs) return [];
  if (Array.isArray(cs)) return cs;
  // Object form: { onLoad: [...], onChange: [...], onSubmit: [...] }
  const out: any[] = [];
  for (const key of Object.keys(cs)) {
    const arr = cs[key];
    if (Array.isArray(arr)) out.push(...arr.map((s: any) => ({ type: key, ...s })));
  }
  return out;
}
