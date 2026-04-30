import { describe, it, expect, vi } from "vitest";
import {
  compileAllScripts,
  makeScriptGlobals,
  runOnChange,
  runOnLoad,
  runOnSubmit,
} from "../runner";
import { initFormState, formReducer, type FormState } from "../../formState";
import { buildGForm } from "../../gForm";
import type { CatalogVariable } from "../../types";

const vars: CatalogVariable[] = [
  { id: "color_id", name: "color", label: "Color", type: 6, display_type: "Single Line Text", mandatory: false, order: 0, help_text: null },
  { id: "size_id", name: "size", label: "Size", type: 3, display_type: "Select Box", mandatory: false, order: 1, help_text: null, choices: [{ value: "s", label: "S" }, { value: "m", label: "M" }] },
];

function makeContext() {
  let state: FormState = initFormState(vars);
  const dispatch = (a: any) => { state = formReducer(state, a); };
  const gForm = buildGForm({ getState: () => state, dispatch });
  const globals = makeScriptGlobals(gForm);
  return { gForm, globals, getState: () => state };
}

describe("script runner", () => {
  it("runs an onLoad script that calls g_form.setValue", () => {
    const { globals, getState } = makeContext();
    const compiled = compileAllScripts([
      { type: "onLoad", script: "function onLoad() { g_form.setValue('color', 'green'); }" },
    ], getState());
    runOnLoad(compiled, globals);
    expect(getState().fields.color.value).toBe("green");
  });

  it("runs an onChange script for the specific fieldName only, with SN signature", () => {
    const { globals, getState } = makeContext();
    const compiled = compileAllScripts([
      {
        type: "onChange",
        fieldName: "IO:color_id",
        script: `function onChange(control, oldValue, newValue, isLoading) {
                   if (isLoading) return;
                   if (newValue === 'red') g_form.setValue('size', 's');
                 }`,
      },
    ], getState());
    runOnChange(compiled, globals, "color", "", "red", false);
    expect(getState().fields.size.value).toBe("s");
    // Wrong field name: should not fire
    const sizeBefore = getState().fields.size.value;
    runOnChange(compiled, globals, "size", "s", "m", false);
    expect(getState().fields.size.value).toBe(sizeBefore);
  });

  it("onSubmit returning false cancels", () => {
    const { globals, getState } = makeContext();
    const compiled = compileAllScripts([
      { type: "onSubmit", script: "function onSubmit() { return false; }" },
    ], getState());
    expect(runOnSubmit(compiled, globals)).toBe(false);
  });

  it("onSubmit returning truthy/undefined allows submit", () => {
    const { globals, getState } = makeContext();
    const compiled = compileAllScripts([
      { type: "onSubmit", script: "function onSubmit() { /* implicit undefined */ }" },
    ], getState());
    expect(runOnSubmit(compiled, globals)).toBe(true);
  });

  it("scripts that throw don't take down the form", () => {
    const { globals, getState } = makeContext();
    const compiled = compileAllScripts([
      { type: "onLoad", script: "function onLoad() { throw new Error('boom'); }" },
    ], getState());
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    runOnLoad(compiled, globals);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("g_form.getControl().value = X is observable as setValue", () => {
    const { globals, getState } = makeContext();
    const compiled = compileAllScripts([
      {
        type: "onChange",
        fieldName: "IO:color_id",
        script: `function onChange(control, o, n, isLoading) {
                   if (isLoading) return;
                   var ctl = g_form.getControl('size');
                   ctl.value = 'm';
                 }`,
      },
    ], getState());
    runOnChange(compiled, globals, "color", "", "blue", false);
    expect(getState().fields.size.value).toBe("m");
  });

  it("GlideAjax stub doesn't throw and invokes callback eventually", async () => {
    const { globals, getState } = makeContext();
    const compiled = compileAllScripts([
      {
        type: "onLoad",
        script: `function onLoad() {
                   var ga = new GlideAjax('SomeProcessor');
                   ga.addParam('sysparm_name', 'foo');
                   ga.getXML(function(resp) { g_form.setValue('color', 'callback-fired'); });
                 }`,
      },
    ], getState());
    runOnLoad(compiled, globals);
    // The callback runs in a microtask, so flush it.
    await Promise.resolve();
    await Promise.resolve();
    expect(getState().fields.color.value).toBe("callback-fired");
  });
});
