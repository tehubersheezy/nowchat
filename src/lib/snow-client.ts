const STORAGE_KEY = "nowchat:snow:credentials";

export interface SnowCredentials {
  instance: string;
  username: string;
  password: string;
}

function envSnowCredentials(): SnowCredentials | null {
  const instance = import.meta.env.VITE_SN_INSTANCE;
  const username = import.meta.env.VITE_SN_USERNAME;
  const password = import.meta.env.VITE_SN_PASSWORD;
  if (!instance || !username || !password) return null;
  return { instance, username, password };
}

export function loadSnowCredentials(): SnowCredentials | null {
  if (typeof window === "undefined") return null;
  // .env (VITE_SN_*) is authoritative for dev — it wins over any saved
  // localStorage creds so a stale/wrong saved password can't shadow it.
  const fromEnv = envSnowCredentials();
  if (fromEnv) return fromEnv;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SnowCredentials>;
    if (!parsed.instance || !parsed.username || !parsed.password) return null;
    return parsed as SnowCredentials;
  } catch {
    return null;
  }
}

export function saveSnowCredentials(creds: SnowCredentials | null): void {
  if (creds) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(creds));
  } else {
    window.localStorage.removeItem(STORAGE_KEY);
  }
}

interface SnowFetchInit extends Omit<RequestInit, "body"> {
  params?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
}

async function snowFetch<T>(path: string, init: SnowFetchInit = {}): Promise<T> {
  const creds = loadSnowCredentials();
  if (!creds) {
    throw new Error(
      "ServiceNow credentials are not configured. Open the SN settings to set instance URL, username, and password.",
    );
  }

  const url = new URL(`/api/sn${path}`, window.location.origin);
  if (init.params) {
    for (const [key, value] of Object.entries(init.params)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }

  const headers: Record<string, string> = {
    "X-Snow-Instance": creds.instance,
    Authorization: `Basic ${btoa(`${creds.username}:${creds.password}`)}`,
    Accept: "application/json",
    ...((init.headers as Record<string, string>) ?? {}),
  };

  let body: BodyInit | undefined;
  if (init.body !== undefined) {
    if (typeof init.body === "string" || init.body instanceof FormData) {
      body = init.body as BodyInit;
    } else {
      headers["Content-Type"] ??= "application/json";
      body = JSON.stringify(init.body);
    }
  }

  const response = await fetch(url.toString(), {
    method: init.method ?? "GET",
    headers,
    body,
    signal: init.signal,
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(
      `ServiceNow ${response.status} ${response.statusText}: ${text.slice(0, 500)}`,
    );
  }

  return (await response.json()) as T;
}

interface SnowResultEnvelope<T> {
  result: T;
}

export interface QueryTableArgs {
  table: string;
  query?: string;
  fields?: string[];
  limit?: number;
  offset?: number;
  displayValue?: "true" | "false" | "all";
}

export async function queryTable<T = Record<string, unknown>>(
  args: QueryTableArgs,
  signal?: AbortSignal,
): Promise<T[]> {
  const data = await snowFetch<SnowResultEnvelope<T[]>>(
    `/api/now/table/${encodeURIComponent(args.table)}`,
    {
      params: {
        sysparm_query: args.query,
        sysparm_fields: args.fields?.join(","),
        sysparm_limit: args.limit ?? 50,
        sysparm_offset: args.offset,
        sysparm_display_value: args.displayValue ?? "true",
        sysparm_exclude_reference_link: "true",
      },
      signal,
    },
  );
  return data.result;
}

export interface AggregateArgs {
  table: string;
  query?: string;
  groupBy?: string[];
  count?: boolean;
  countField?: string;
  sumFields?: string[];
  avgFields?: string[];
  minFields?: string[];
  maxFields?: string[];
  having?: string;
  orderBy?: string;
}

export async function aggregate<T = Record<string, unknown>>(
  args: AggregateArgs,
  signal?: AbortSignal,
): Promise<T[]> {
  const data = await snowFetch<SnowResultEnvelope<T[]>>(
    `/api/now/stats/${encodeURIComponent(args.table)}`,
    {
      params: {
        sysparm_query: args.query,
        sysparm_group_by: args.groupBy?.join(","),
        sysparm_count: args.count ? "true" : undefined,
        sysparm_count_field: args.countField,
        sysparm_sum_fields: args.sumFields?.join(","),
        sysparm_avg_fields: args.avgFields?.join(","),
        sysparm_min_fields: args.minFields?.join(","),
        sysparm_max_fields: args.maxFields?.join(","),
        sysparm_having: args.having,
        sysparm_orderby: args.orderBy,
        sysparm_display_value: "true",
      },
      signal,
    },
  );
  return data.result;
}

export async function getCatalogItems<T = Record<string, unknown>>(
  args: { catalogSysId?: string; query?: string; limit?: number } = {},
  signal?: AbortSignal,
): Promise<T[]> {
  const data = await snowFetch<SnowResultEnvelope<T[]>>(
    `/api/sn_sc/servicecatalog/items`,
    {
      params: {
        sysparm_text: args.query,
        sysparm_catalog: args.catalogSysId,
        sysparm_limit: args.limit ?? 25,
      },
      signal,
    },
  );
  return data.result;
}

export async function getCatalogItem<T = Record<string, unknown>>(
  sysId: string,
  signal?: AbortSignal,
): Promise<T> {
  const data = await snowFetch<SnowResultEnvelope<T>>(
    `/api/sn_sc/servicecatalog/items/${encodeURIComponent(sysId)}`,
    { signal },
  );
  return data.result;
}

export async function updateRecord<T = Record<string, unknown>>(
  table: string,
  sysId: string,
  fields: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  const data = await snowFetch<SnowResultEnvelope<T>>(
    `/api/now/table/${encodeURIComponent(table)}/${encodeURIComponent(sysId)}`,
    {
      method: "PATCH",
      body: fields,
      signal,
    },
  );
  return data.result;
}

export async function addWorkNote(
  table: string,
  sysId: string,
  note: string,
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  return updateRecord(table, sysId, { work_notes: note }, signal);
}

export async function changeState(
  table: string,
  sysId: string,
  state: string,
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  return updateRecord(table, sysId, { state }, signal);
}

export async function assignRecord(
  table: string,
  sysId: string,
  args: { assignedTo?: string; assignmentGroup?: string },
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  const fields: Record<string, unknown> = {};
  if (args.assignedTo !== undefined) fields.assigned_to = args.assignedTo;
  if (args.assignmentGroup !== undefined)
    fields.assignment_group = args.assignmentGroup;
  return updateRecord(table, sysId, fields, signal);
}

export interface OrderNowResult {
  request_number: string;
  request_id: string;
  request_item_id?: string;
  request_item_number?: string;
  sys_id?: string;
  [key: string]: unknown;
}

export async function orderNowItem(
  sysId: string,
  variables: Record<string, unknown>,
  quantity = 1,
  signal?: AbortSignal,
): Promise<OrderNowResult> {
  const data = await snowFetch<SnowResultEnvelope<OrderNowResult>>(
    `/api/sn_sc/servicecatalog/items/${encodeURIComponent(sysId)}/order_now`,
    {
      method: "POST",
      body: { sysparm_quantity: String(quantity), variables },
      signal,
    },
  );
  return data.result;
}

export interface ScorecardArgs {
  uuids?: string[];
  display?: boolean;
  favorites?: boolean;
  key?: boolean;
  limit?: number;
}

export async function getScorecards<T = Record<string, unknown>>(
  args: ScorecardArgs = {},
  signal?: AbortSignal,
): Promise<T[]> {
  const data = await snowFetch<SnowResultEnvelope<T[]>>(
    `/api/now/pa/scorecards`,
    {
      params: {
        sysparm_uuid: args.uuids?.join(","),
        sysparm_display: args.display === false ? "false" : "true",
        sysparm_favorites: args.favorites ? "true" : undefined,
        sysparm_key: args.key ? "true" : undefined,
        sysparm_per_page: args.limit ?? 20,
      },
      signal,
    },
  );
  return data.result;
}

export interface IndicatorRow {
  sys_id: string;
  name: string;
  description?: string;
  frequency?: string;
  direction?: string;
  aggregate?: string;
}

export async function searchIndicators(
  args: { query?: string; limit?: number; activeOnly?: boolean } = {},
  signal?: AbortSignal,
): Promise<IndicatorRow[]> {
  const parts: string[] = [];
  if (args.query) {
    const q = args.query.replace(/[\^=,]/g, (c) => `\\${c}`);
    parts.push(`nameLIKE${q}^ORdescriptionLIKE${q}`);
  }
  if (args.activeOnly !== false) parts.push("active=true");
  const sysparm_query = parts.length ? parts.join("^") : undefined;

  const rows = await queryTable<IndicatorRow>(
    {
      table: "pa_indicators",
      query: sysparm_query,
      fields: [
        "sys_id",
        "name",
        "description",
        "frequency",
        "direction",
        "aggregate",
      ],
      limit: args.limit ?? 15,
      displayValue: "true",
    },
    signal,
  );
  return rows;
}

export interface IndicatorTrendArgs {
  uuid: string;
  from?: string;
  to?: string;
  breakdownSysId?: string;
  perPage?: number;
}

export interface IndicatorTrendScore {
  end_at: string;
  start_at: string;
  period: string;
  value: number | null;
  value_formatted: string;
}

export interface IndicatorTrendResult {
  uuid: string;
  name: string;
  description?: string;
  formula?: string;
  direction?: number;
  direction_label?: string;
  frequency_label?: string;
  precision?: number;
  unit?: { display_value?: string; format?: string };
  value: number | null;
  value_formatted?: string;
  target?: number | null;
  target_formatted?: string;
  gap?: number | null;
  gapperc?: number | null;
  change?: number | null;
  changeperc?: number | null;
  scores: IndicatorTrendScore[];
  element?: { display_value?: string };
}

export async function getIndicatorTrend(
  args: IndicatorTrendArgs,
  signal?: AbortSignal,
): Promise<IndicatorTrendResult[]> {
  const data = await snowFetch<SnowResultEnvelope<IndicatorTrendResult[]>>(
    `/api/now/pa/scorecards`,
    {
      params: {
        sysparm_uuid: args.uuid,
        sysparm_include_scores: "true",
        sysparm_display_value: "true",
        sysparm_from: args.from,
        sysparm_to: args.to,
        sysparm_breakdown: args.breakdownSysId,
        sysparm_per_page: args.perPage ?? 50,
      },
      signal,
    },
  );
  return data.result;
}
