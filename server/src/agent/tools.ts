import { tool, zodSchema, type Tool } from "ai";
import { z } from "zod";
import type { SnowClient } from "../snow/client.js";

/** Wrap a SN call so failures come back to the model as adaptable text. */
async function safe<T>(fn: () => Promise<T>): Promise<T | { error: string }> {
  try {
    return await fn();
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

export function buildServerTools(snow: SnowClient): Record<string, Tool> {
  return {
    sn_query_table: tool({
      description:
        "Query records from any ServiceNow table via the Table API. Use for record-level slices, reference lookups, and discovering breakdowns (pa_breakdowns). Prefer sn_aggregate for counts/sums/averages — don't fetch records just to count them. Common tables: incident, problem, change_request, sc_req_item, task_ci, task_sla, sys_user_group, sys_choice.",
      inputSchema: zodSchema(
        z.object({
          table: z.string().describe("Table name, e.g. 'incident'."),
          query: z
            .string()
            .optional()
            .describe(
              "Encoded sysparm_query (e.g. 'active=true^priority=1^ORDERBYDESCsys_created_on').",
            ),
          fields: z
            .array(z.string())
            .optional()
            .describe("Fields to return; omit for defaults. Dotwalking allowed (e.g. 'cmdb_ci.name')."),
          limit: z.number().int().positive().max(500).optional().describe("Default 50."),
          offset: z.number().int().nonnegative().optional(),
        }),
      ),
      execute: (args) => safe(() => snow.queryTable(args)),
    }),

    sn_aggregate: tool({
      description:
        "Aggregate ServiceNow records via the Aggregate API (GlideAggregate). Computes COUNT/SUM/AVG/MIN/MAX with group-by, having, and order-by. This is the workhorse for cutting data: counts by priority/group/CI/state, averages of durations, trends bucketed by a date field via groupBy. Values come back as strings — parse numerically before charting.",
      inputSchema: zodSchema(
        z.object({
          table: z.string(),
          query: z.string().optional().describe("sysparm_query filter."),
          groupBy: z.array(z.string()).optional().describe("e.g. ['priority'] or ['assignment_group']."),
          count: z.boolean().optional().describe("Include row count per group."),
          sumFields: z.array(z.string()).optional(),
          avgFields: z.array(z.string()).optional(),
          minFields: z.array(z.string()).optional(),
          maxFields: z.array(z.string()).optional(),
          having: z.string().optional().describe("e.g. 'COUNT^>^100'."),
          orderBy: z.string().optional(),
        }),
      ),
      execute: (args) => safe(() => snow.aggregate(args)),
    }),

    sn_get_scorecards: tool({
      description:
        "List Performance Analytics scorecards — current values for indicators, no time series. Use to discover which indicators have data right now.",
      inputSchema: zodSchema(
        z.object({
          uuids: z.array(z.string()).optional(),
          favorites: z.boolean().optional(),
          key: z.boolean().optional().describe("Only key (starred) indicators."),
          limit: z.number().int().positive().max(100).optional(),
        }),
      ),
      execute: (args) => safe(() => snow.getScorecards(args)),
    }),

    sn_search_indicators: tool({
      description:
        "Search Performance Analytics indicators by name/description to find a UUID for sn_get_indicator_trend. Example names: '% overdue incidents', 'MTTR', 'Number of open incidents', 'Average age open incidents'.",
      inputSchema: zodSchema(
        z.object({
          query: z.string().optional().describe("Free-text; omit to list active indicators."),
          limit: z.number().int().positive().max(50).optional(),
        }),
      ),
      execute: (args) => safe(() => snow.searchIndicators(args)),
    }),

    sn_get_indicator_trend: tool({
      description:
        "Time-series scores for a PA indicator: historical values, current value, target, direction (2=Minimize, 3=Maximize), unit. Pass breakdownSysId (a pa_breakdowns sys_id) to get one series per breakdown element (e.g. trend split by Priority). Primary data source for trend charts.",
      inputSchema: zodSchema(
        z.object({
          uuid: z.string().describe("From sn_search_indicators."),
          from: z.string().optional().describe("YYYY-MM-DD"),
          to: z.string().optional().describe("YYYY-MM-DD"),
          breakdownSysId: z.string().optional(),
          perPage: z.number().int().positive().max(200).optional(),
        }),
      ),
      execute: (args) => safe(() => snow.getIndicatorTrend(args)),
    }),

    sn_schema: tool({
      description:
        "Discover the fields of a ServiceNow table (including inherited fields from parent tables like task). Use before slicing an unfamiliar table so group-bys and filters target real fields. For choice-list values, query sys_choice via sn_query_table (query: 'name=<table>^element=<field>').",
      inputSchema: zodSchema(
        z.object({ table: z.string().describe("e.g. 'incident'") }),
      ),
      execute: ({ table }) => safe(() => snow.getSchema(table)),
    }),

    suggest_followups: tool({
      description:
        "Offer the user 1-4 short clickable chips as quick answers to a clarifying question, or as suggested next cuts of the data. Use whenever you ask a question with a small set of likely answers (dimension? time range?). Each item: short label (≤30 chars) + full prompt sent verbatim when clicked.",
      inputSchema: zodSchema(
        z.object({
          items: z
            .array(
              z.object({
                label: z.string().max(40),
                prompt: z.string(),
              }),
            )
            .min(1)
            .max(6),
        }),
      ),
      execute: async () => ({ ok: true }),
    }),
  };
}
