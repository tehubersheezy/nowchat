import { describe, it, expect } from "vitest";
import { initFormState, formReducer, type FormState } from "../formState";
import { buildGForm } from "../gForm";
import type { CatalogVariable } from "../types";

const vars: CatalogVariable[] = [
  { id: "v1id", name: "color", label: "Color", type: 6, display_type: "Single Line Text", mandatory: false, order: 0, help_text: null, default_value: "blue" },
  { id: "v2id", name: "priority", label: "Priority", type: 3, display_type: "Select Box", mandatory: false, order: 1, help_text: null, choices: [{ value: "1", label: "High" }, { value: "2", label: "Med" }] },
];

function makeContext() {
  let state: FormState = initFormState(vars);
  const dispatch = (a: any) => { state = formReducer(state, a); };
  const gForm = buildGForm({ getState: () => state, dispatch });
  return { gForm, getState: () => state };
}

describe("gForm Tier A", () => {
  it("setValue / getValue", () => {
    const { gForm } = makeContext();
    expect(gForm.getValue("color")).toBe("blue");
    gForm.setValue("color", "red");
    expect(gForm.getValue("color")).toBe("red");
  });

  it("resolves IO:<id> references (used by UI policies)", () => {
    const { gForm } = makeContext();
    gForm.setValue("IO:v1id", "green");
    expect(gForm.getValue("color")).toBe("green");
  });

  it("setVisible / setMandatory / setReadOnly toggle field state", () => {
    const { gForm, getState } = makeContext();
    gForm.setVisible("color", false);
    expect(getState().fields.color.visible).toBe(false);
    gForm.setMandatory("color", true);
    expect(gForm.isMandatory("color")).toBe(true);
    gForm.setReadOnly("color", true);
    expect(getState().fields.color.readonly).toBe(true);
    expect(gForm.isEditableField("color")).toBe(false);
  });

  it("addOption / removeOption / clearOptions", () => {
    const { gForm, getState } = makeContext();
    gForm.addOption("priority", "3", "Low");
    expect(getState().fields.priority.choices?.find((c) => c.value === "3")).toEqual({ value: "3", label: "Low" });
    gForm.removeOption("priority", "1");
    expect(getState().fields.priority.choices?.find((c) => c.value === "1")).toBeUndefined();
    gForm.clearOptions("priority");
    expect(getState().fields.priority.choices).toEqual([]);
  });

  it("showFieldMsg / hideFieldMsg(true)", () => {
    const { gForm, getState } = makeContext();
    gForm.showFieldMsg("color", "Bad pick", "error");
    expect(getState().fields.color.messages).toEqual([{ type: "error", message: "Bad pick" }]);
    gForm.hideFieldMsg("color", true);
    expect(getState().fields.color.messages).toEqual([]);
  });

  it("addInfoMessage adds form-level message", () => {
    const { gForm, getState } = makeContext();
    gForm.addInfoMessage("Welcome");
    expect(getState().formMessages).toEqual([{ type: "info", message: "Welcome" }]);
  });

  it("disableChoice / getChoice", () => {
    const { gForm } = makeContext();
    expect(gForm.disableChoice("priority", "1")).toBe(true);
    expect(gForm.getChoice("priority", "1")?.disabled).toBe(true);
  });

  it("getControl proxy translates writes to setValue", () => {
    const { gForm } = makeContext();
    const ctl = gForm.getControl("color");
    (ctl as any).value = "purple";
    expect(gForm.getValue("color")).toBe("purple");
  });

  it("safe stubs do not throw", () => {
    const { gForm } = makeContext();
    expect(() => gForm.flash()).not.toThrow();
    expect(() => gForm.addDecoration()).not.toThrow();
    expect(() => gForm.showRelatedLists()).not.toThrow();
  });
});
