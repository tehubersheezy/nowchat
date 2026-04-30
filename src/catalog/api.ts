import type { CatalogItem, ReferenceRow, SubmitResult } from "./types";

async function asJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  const parsed = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const message = parsed?.error?.message ?? res.statusText ?? "request failed";
    throw new Error(`[${res.status}] ${message}`);
  }
  return parsed as T;
}

export async function fetchItem(sysId: string): Promise<CatalogItem> {
  const res = await fetch(`/api/sn/catalog/items/${encodeURIComponent(sysId)}`, {
    headers: { Accept: "application/json" },
  });
  return asJson<CatalogItem>(res);
}

export async function searchReference(opts: {
  table: string;
  query: string;
  limit?: number;
  refQualifier?: string;
}): Promise<ReferenceRow[]> {
  const params = new URLSearchParams();
  params.set("table", opts.table);
  params.set("query", opts.query);
  if (opts.limit) params.set("limit", String(opts.limit));
  if (opts.refQualifier) params.set("refQualifier", opts.refQualifier);
  const res = await fetch(`/api/sn/reference?${params.toString()}`, {
    headers: { Accept: "application/json" },
  });
  return asJson<ReferenceRow[]>(res);
}

export async function submitOrderNow(
  sysId: string,
  variables: Record<string, unknown>
): Promise<SubmitResult> {
  const res = await fetch(`/api/sn/catalog/items/${encodeURIComponent(sysId)}/order_now`, {
    method: "POST",
    headers: { "content-type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ variables }),
  });
  return asJson<SubmitResult>(res);
}

export type ItemListEntry = {
  sys_id: string;
  name: string;
  short_description: string | null;
  type: string;
  catalogs: Array<{ sys_id: string; title: string }>;
  category: { sys_id: string; title: string } | null;
};

export async function listItems(): Promise<ItemListEntry[]> {
  const res = await fetch(`/api/sn/catalog/items?limit=200`, {
    headers: { Accept: "application/json" },
  });
  return asJson<ItemListEntry[]>(res);
}
