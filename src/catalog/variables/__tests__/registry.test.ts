import { describe, it, expect } from "vitest";
import { resolveVariableComponent } from "../registry";
import Unsupported from "../Unsupported";

const SUPPORTED = [
  "Single Line Text",
  "Multi Line Text",
  "Wide Single Line Text",
  "Email",
  "IP Address",
  "Select Box",
  "Multiple Choice",
  "Yes / No",
  "Reference",
  "Lookup Select Box",
  "List Collector",
  "Date/Time",
  "Duration",
  "Container Start",
  "Rich Text Label",
  "Requested For",
];

describe("resolveVariableComponent", () => {
  it("returns a component for every supported display_type", () => {
    for (const dt of SUPPORTED) {
      const Comp = resolveVariableComponent(dt);
      expect(Comp, `${dt} must resolve`).toBeTruthy();
      expect(Comp).not.toBe(Unsupported);
    }
  });

  it("returns Unsupported for unknown display_types", () => {
    expect(resolveVariableComponent("Hologram")).toBe(Unsupported);
    expect(resolveVariableComponent(null)).toBe(Unsupported);
    expect(resolveVariableComponent(undefined as unknown as string)).toBe(Unsupported);
  });
});
