import type { Env } from "../env.js";

type Params = Record<string, string | number | boolean | undefined>;

export interface QueryTableArgs {
  table: string;
  query?: string;
  fields?: string[];
  limit?: number;
  offset?: number;
  displayValue?: "true" | "false" | "all";
}

export interface AggregateArgs {
  table: string;
  query?: string;
  groupBy?: string[];
  count?: boolean;
  sumFields?: string[];
  avgFields?: string[];
  minFields?: string[];
  maxFields?: string[];
  having?: string;
  orderBy?: string;
}

export interface ScorecardArgs {
  uuids?: string[];
  favorites?: boolean;
  key?: boolean;
  limit?: number;
}

export interface IndicatorTrendArgs {
  uuid: string;
  from?: string;
  to?: string;
  breakdownSysId?: string;
  perPage?: number;
}

export class SnowClient {
  constructor(private readonly env: Env) {}

  private async fetchJson<T>(path: string, params: Params = {}): Promise<T> {
    const url = new URL(this.env.snInstance + path);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
    const auth = Buffer.from(
      `${this.env.snUsername}:${this.env.snPassword}`,
    ).toString("base64");
    const response = await fetch(url, {
      headers: { Authorization: `Basic ${auth}`, Accept: "application/json" },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(
        `ServiceNow ${response.status} ${response.statusText}: ${text.slice(0, 500)}`,
      );
    }
    const data = (await response.json()) as { result: T };
    return data.result;
  }

  queryTable<T = Record<string, unknown>>(args: QueryTableArgs): Promise<T[]> {
    return this.fetchJson<T[]>(
      `/api/now/table/${encodeURIComponent(args.table)}`,
      {
        sysparm_query: args.query,
        sysparm_fields: args.fields?.join(","),
        sysparm_limit: args.limit ?? 50,
        sysparm_offset: args.offset,
        sysparm_display_value: args.displayValue ?? "true",
        sysparm_exclude_reference_link: "true",
      },
    );
  }

  aggregate<T = Record<string, unknown>>(args: AggregateArgs): Promise<T[]> {
    return this.fetchJson<T[]>(
      `/api/now/stats/${encodeURIComponent(args.table)}`,
      {
        sysparm_query: args.query,
        sysparm_group_by: args.groupBy?.join(","),
        sysparm_count: args.count ? "true" : undefined,
        sysparm_sum_fields: args.sumFields?.join(","),
        sysparm_avg_fields: args.avgFields?.join(","),
        sysparm_min_fields: args.minFields?.join(","),
        sysparm_max_fields: args.maxFields?.join(","),
        sysparm_having: args.having,
        sysparm_orderby: args.orderBy,
        sysparm_display_value: "true",
      },
    );
  }

  getScorecards<T = Record<string, unknown>>(args: ScorecardArgs): Promise<T[]> {
    return this.fetchJson<T[]>(`/api/now/pa/scorecards`, {
      sysparm_uuid: args.uuids?.join(","),
      sysparm_display: "true",
      sysparm_favorites: args.favorites ? "true" : undefined,
      sysparm_key: args.key ? "true" : undefined,
      sysparm_per_page: args.limit ?? 20,
    });
  }

  async searchIndicators(args: { query?: string; limit?: number }) {
    const parts: string[] = ["active=true"];
    if (args.query) {
      const q = args.query.replace(/[\^=,]/g, (c) => `\\${c}`);
      parts.unshift(`nameLIKE${q}^ORdescriptionLIKE${q}`);
    }
    return this.queryTable({
      table: "pa_indicators",
      query: parts.join("^"),
      fields: ["sys_id", "name", "description", "frequency", "direction", "aggregate"],
      limit: args.limit ?? 15,
    });
  }

  getIndicatorTrend<T = Record<string, unknown>>(
    args: IndicatorTrendArgs,
  ): Promise<T[]> {
    return this.fetchJson<T[]>(`/api/now/pa/scorecards`, {
      sysparm_uuid: args.uuid,
      sysparm_include_scores: "true",
      sysparm_display_value: "true",
      sysparm_from: args.from,
      sysparm_to: args.to,
      sysparm_breakdown: args.breakdownSysId,
      sysparm_per_page: args.perPage ?? 50,
    });
  }

  /**
   * Field catalog for a table, including fields inherited from parents
   * (walks sys_db_object.super_class up to 5 hops, e.g. incident -> task).
   */
  async getSchema(table: string) {
    const chain: string[] = [];
    let current: string | undefined = table;
    for (let hop = 0; hop < 5 && current; hop++) {
      chain.push(current);
      const rows: { "super_class.name": string }[] = await this.queryTable<{
        "super_class.name": string;
      }>({
        table: "sys_db_object",
        query: `name=${current}`,
        fields: ["super_class.name"],
        limit: 1,
        displayValue: "false",
      });
      current = rows[0]?.["super_class.name"] || undefined;
    }
    const fields = await this.queryTable({
      table: "sys_dictionary",
      query: `nameIN${chain.join(",")}^elementISNOTEMPTY`,
      fields: ["name", "element", "column_label", "internal_type", "reference"],
      limit: 400,
      displayValue: "true",
    });
    return { tableChain: chain, fields };
  }
}
