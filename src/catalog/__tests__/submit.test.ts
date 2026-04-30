import { describe, it, expect } from "vitest";
import { buildSubmitPayload } from "../submit";
import type { CatalogVariable } from "../types";

const variables: CatalogVariable[] = [
  { id: "1", name: "first_name", label: "First", type: 6, display_type: "Single Line Text", mandatory: false, order: 0, help_text: null },
  { id: "2", name: "groups", label: "Groups", type: 21, display_type: "List Collector", mandatory: false, order: 1, help_text: null, reference: "sys_user_group" },
  { id: "3", name: "container", label: "Section", type: 19, display_type: "Container Start", mandatory: false, order: 2, help_text: null },
];

describe("buildSubmitPayload", () => {
  it("excludes Container Start and Rich Text Label entries", () => {
    const out = buildSubmitPayload(variables, { first_name: "Abey", groups: "a,b", container: "x" });
    expect(out).toEqual({ first_name: "Abey", groups: "a,b" });
  });

  it("drops empty-string values for non-mandatory variables", () => {
    const out = buildSubmitPayload(variables, { first_name: "", groups: "" });
    expect(out).toEqual({});
  });

  it("keeps falsy values for mandatory variables to surface server-side validation", () => {
    const mandatory: CatalogVariable[] = [{ ...variables[0], mandatory: true }];
    const out = buildSubmitPayload(mandatory, { first_name: "" });
    expect(out).toEqual({ first_name: "" });
  });
});
