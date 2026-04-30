import { submitOrderNow } from "./api";
import type { CatalogVariable, SubmitResult } from "./types";

const NON_SUBMITTABLE_DISPLAY_TYPES = new Set([
  "Container Start",
  "Container End",
  "Rich Text Label",
  "HTML",
]);

export function buildSubmitPayload(
  variables: CatalogVariable[],
  values: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const v of variables) {
    if (v.display_type && NON_SUBMITTABLE_DISPLAY_TYPES.has(v.display_type)) continue;
    const raw = values[v.name];
    if (raw === undefined) continue;
    if (raw === "" && !v.mandatory) continue;
    out[v.name] = raw;
  }
  return out;
}

export async function submit(
  sysId: string,
  variables: CatalogVariable[],
  values: Record<string, unknown>
): Promise<SubmitResult> {
  return submitOrderNow(sysId, buildSubmitPayload(variables, values));
}
