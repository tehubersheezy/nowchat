import {
  getCatalogItem,
  orderNowItem,
  queryTable,
} from "@/lib/snow-client";
import type {
  CatalogItem,
  CatalogVariable,
  ReferenceRow,
  SubmitResult,
} from "./types";

const toBool = (v: unknown): boolean =>
  v === true || v === 1 || v === "1" || v === "true";

const toBoolMaybe = (v: unknown): boolean | undefined =>
  v === undefined ? undefined : toBool(v);

const toNum = (v: unknown, fallback = 0): number => {
  if (typeof v === "number") return Number.isFinite(v) ? v : fallback;
  const parsed = parseFloat(String(v ?? ""));
  return Number.isFinite(parsed) ? parsed : fallback;
};

const adaptVariable = (raw: Record<string, unknown>): CatalogVariable => {
  const children = raw.children;
  return {
    id: String(raw.id ?? raw.sys_id ?? ""),
    name: String(raw.name ?? ""),
    label: String(raw.label ?? ""),
    type: (raw.type as number | string) ?? "",
    display_type: (raw.display_type as string | null) ?? null,
    friendly_type: raw.friendly_type as string | undefined,
    mandatory: toBool(raw.mandatory),
    read_only: toBoolMaybe(raw.read_only),
    active: toBoolMaybe(raw.active),
    order: toNum(raw.order),
    help_text: (raw.help_text as string | null) ?? null,
    default_value: raw.default_value,
    value: raw.value,
    displayvalue: raw.displayvalue,
    max_length: raw.max_length as CatalogVariable["max_length"],
    attributes: raw.attributes as string | undefined,
    reference: raw.reference as string | undefined,
    table: raw.table as string | undefined,
    lookup_table: raw.lookup_table as string | undefined,
    lookup_value: raw.lookup_value as string | undefined,
    lookup_label: raw.lookup_label as string | undefined,
    ref_qualifier: raw.ref_qualifier as string | undefined,
    choices: Array.isArray(raw.choices)
      ? (raw.choices as CatalogVariable["choices"])
      : undefined,
    children: Array.isArray(children)
      ? (children as Record<string, unknown>[]).map(adaptVariable)
      : undefined,
    containerType: raw.containerType as string | undefined,
    columnCount: raw.columnCount as number | undefined,
    layout: raw.layout as string | undefined,
    containerEndId: raw.containerEndId as string | undefined,
    containerSplitId: raw.containerSplitId as string | undefined,
    hasSplit: raw.hasSplit as boolean | undefined,
    render_label: toBoolMaybe(raw.render_label),
    conversational_label:
      (raw.conversational_label as string | null | undefined) ?? null,
  };
};

const adaptItem = (raw: Record<string, unknown>): CatalogItem => ({
  sys_id: String(raw.sys_id ?? ""),
  name: String(raw.name ?? ""),
  short_description: (raw.short_description as string | null) ?? null,
  description: (raw.description as string | null) ?? null,
  type: (raw.type as CatalogItem["type"]) ?? "catalog_item",
  catalogs: Array.isArray(raw.catalogs)
    ? (raw.catalogs as CatalogItem["catalogs"])
    : [],
  category: (raw.category as CatalogItem["category"]) ?? null,
  categories: Array.isArray(raw.categories)
    ? (raw.categories as CatalogItem["categories"])
    : [],
  variables: Array.isArray(raw.variables)
    ? (raw.variables as Record<string, unknown>[]).map(adaptVariable)
    : [],
  ui_policy: raw.ui_policy as unknown[] | undefined,
  client_script: raw.client_script,
});

export async function fetchItem(sysId: string): Promise<CatalogItem> {
  const raw = await getCatalogItem<Record<string, unknown>>(sysId);
  return adaptItem(raw);
}

const escapeQuery = (q: string): string =>
  q.replace(/[\^=,]/g, (c) => `\\${c}`);

export async function searchReference(opts: {
  table: string;
  query: string;
  limit?: number;
  refQualifier?: string;
}): Promise<ReferenceRow[]> {
  const parts: string[] = [];
  if (opts.query) {
    const q = escapeQuery(opts.query);
    parts.push(
      `nameLIKE${q}^ORnumberLIKE${q}^ORshort_descriptionLIKE${q}^ORuser_nameLIKE${q}`,
    );
  }
  if (opts.refQualifier) parts.push(opts.refQualifier);
  const sysparm_query = parts.join("^");

  const rows = await queryTable<Record<string, unknown>>({
    table: opts.table,
    query: sysparm_query || undefined,
    fields: ["sys_id", "name", "number", "short_description", "user_name"],
    limit: opts.limit ?? 10,
    displayValue: "true",
  });

  return rows.map((r) => ({
    sys_id: String(r.sys_id ?? ""),
    display_value: String(
      r.name || r.number || r.short_description || r.user_name || r.sys_id || "",
    ),
  }));
}

export async function submitOrderNow(
  sysId: string,
  variables: Record<string, unknown>,
): Promise<SubmitResult> {
  const r = await orderNowItem(sysId, variables);
  return {
    request_number: r.request_number,
    request_id: r.request_id,
    table: "sc_request",
    sys_id: r.sys_id ?? r.request_id,
  };
}

export type ItemListEntry = {
  sys_id: string;
  name: string;
  short_description: string | null;
  type: string;
  catalogs: Array<{ sys_id: string; title: string }>;
  category: { sys_id: string; title: string } | null;
};
