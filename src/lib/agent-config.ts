import { tool, zodSchema, type Tool } from "ai";
import { z } from "zod";
import {
  addWorkNote,
  aggregate,
  assignRecord,
  changeState,
  getCatalogItem,
  getCatalogItems,
  getIndicatorTrend,
  getScorecards,
  queryTable,
  searchIndicators,
  updateRecord,
} from "@/lib/snow-client";

export type Persona = "all" | "end_user" | "itil" | "leadership";

export interface PromptSuggestion {
  title: string;
  label: string;
  prompt: string;
}

type ToolMap = Record<string, Tool>;

type ToolGroup =
  | "core"
  | "catalog_browse"
  | "catalog_submit"
  | "tickets_read"
  | "tickets_write"
  | "analytics";

const PERSONA_GROUPS: Record<Persona, ToolGroup[]> = {
  all: [
    "core",
    "catalog_browse",
    "catalog_submit",
    "tickets_read",
    "tickets_write",
    "analytics",
  ],
  end_user: ["core", "catalog_browse", "catalog_submit", "tickets_read"],
  itil: [
    "core",
    "catalog_browse",
    "catalog_submit",
    "tickets_read",
    "tickets_write",
    "analytics",
  ],
  leadership: ["core", "tickets_read", "analytics"],
};

// ---------------------------------------------------------------------------
// Tool definitions, organized by group
// ---------------------------------------------------------------------------

const coreTools: ToolMap = {
  render_chart: tool({
    description:
      "Render an Apache ECharts chart inline in the chat. Use whenever a visualization would help.",
    inputSchema: zodSchema(
      z.object({
        title: z
          .string()
          .optional()
          .describe("Optional title shown above the chart."),
        option: z
          .record(z.string(), z.unknown())
          .describe(
            "An ECharts option object. Must be a standalone, valid configuration.",
          ),
      }),
    ),
    execute: async () => ({ ok: true }),
  }),
};

const catalogBrowseTools: ToolMap = {
  sn_get_catalog_items: tool({
    description:
      "List Service Catalog items via the Service Catalog API. Use sysparm_text-style search via `query`.",
    inputSchema: zodSchema(
      z.object({
        query: z.string().optional().describe("Free-text search."),
        catalogSysId: z
          .string()
          .optional()
          .describe("Restrict to a specific catalog by sys_id."),
        limit: z.number().int().positive().max(100).optional(),
      }),
    ),
    execute: async (args, { abortSignal }) =>
      getCatalogItems(args, abortSignal),
  }),

  sn_get_catalog_item: tool({
    description:
      "Get a single Service Catalog item with its variables and metadata by sys_id.",
    inputSchema: zodSchema(
      z.object({
        sysId: z.string().describe("The sys_id of the catalog item."),
      }),
    ),
    execute: async ({ sysId }, { abortSignal }) =>
      getCatalogItem(sysId, abortSignal),
  }),

  render_catalog_items: tool({
    description:
      "Display Service Catalog items to the user as a card grid with 'Order now' buttons. Use this whenever the user is browsing or comparing catalog items, instead of listing them in prose. The cards are interactive — clicking 'Order now' triggers an order request for that item. Pass the items you got from sn_get_catalog_items.",
    inputSchema: zodSchema(
      z.object({
        title: z
          .string()
          .optional()
          .describe("Optional heading shown above the grid."),
        items: z
          .array(
            z.object({
              sys_id: z.string(),
              name: z.string(),
              short_description: z.string().optional(),
            }),
          )
          .min(1)
          .describe("Catalog items to display, typically 3-12."),
      }),
    ),
    execute: async () => ({ ok: true }),
  }),
};

const catalogSubmitTools: ToolMap = {
  render_catalog_form: tool({
    description:
      "Render an interactive ServiceNow catalog item order form inline in the chat. The form fetches the item's full variable set from the Service Catalog API and submits via order_now. Use this whenever the user wants to submit, order, or fill out a specific catalog item.",
    inputSchema: zodSchema(
      z.object({
        sys_id: z
          .string()
          .describe(
            "The catalog item's sys_id (find via sn_get_catalog_items if you don't have it).",
          ),
        title: z
          .string()
          .optional()
          .describe("Optional heading shown above the form."),
        instructions: z
          .string()
          .optional()
          .describe(
            "Optional context shown above the form — e.g., 'Fill this out to request a new laptop.'",
          ),
      }),
    ),
    execute: async () => ({ ok: true }),
  }),
};

const ticketsReadTools: ToolMap = {
  sn_query_table: tool({
    description:
      "Query records from a ServiceNow table via the Table API. Returns an array of records.",
    inputSchema: zodSchema(
      z.object({
        table: z
          .string()
          .describe(
            "Table name, e.g. 'incident', 'change_request', 'sc_request'.",
          ),
        query: z
          .string()
          .optional()
          .describe(
            "Encoded sysparm_query string (e.g. 'active=true^priority=1^ORDERBYDESCsys_created_on').",
          ),
        fields: z
          .array(z.string())
          .optional()
          .describe("Field names to return. Omit to get all displayed fields."),
        limit: z
          .number()
          .int()
          .positive()
          .max(500)
          .optional()
          .describe("Max records to return; default 50."),
      }),
    ),
    execute: async ({ table, query, fields, limit }, { abortSignal }) =>
      queryTable({ table, query, fields, limit }, abortSignal),
  }),
};

const ticketsWriteTools: ToolMap = {
  sn_update_record: tool({
    description:
      "Update arbitrary fields on a ServiceNow record. Prefer the semantic helpers (sn_add_work_note, sn_change_state, sn_assign) when applicable; use this for less common field changes.",
    inputSchema: zodSchema(
      z.object({
        table: z.string().describe("Table name, e.g. 'incident'."),
        sysId: z.string().describe("Target record sys_id."),
        fields: z
          .record(z.string(), z.unknown())
          .describe("Field-name → new value pairs."),
      }),
    ),
    execute: async ({ table, sysId, fields }, { abortSignal }) =>
      updateRecord(table, sysId, fields, abortSignal),
  }),

  sn_add_work_note: tool({
    description:
      "Append a work note (internal comment) to a ServiceNow record. Visible to fulfillers, not the requester.",
    inputSchema: zodSchema(
      z.object({
        table: z.string().describe("Table name, e.g. 'incident'."),
        sysId: z.string().describe("Target record sys_id."),
        note: z.string().describe("Work note text."),
      }),
    ),
    execute: async ({ table, sysId, note }, { abortSignal }) =>
      addWorkNote(table, sysId, note, abortSignal),
  }),

  sn_change_state: tool({
    description:
      "Change the state of a ServiceNow record (e.g. set incident state to '6' for Resolved). State value semantics depend on the table; ask the user if unsure.",
    inputSchema: zodSchema(
      z.object({
        table: z.string().describe("Table name, e.g. 'incident'."),
        sysId: z.string().describe("Target record sys_id."),
        state: z
          .string()
          .describe(
            "New state value. For incidents: '1'=New, '2'=In Progress, '3'=On Hold, '6'=Resolved, '7'=Closed, '8'=Canceled.",
          ),
      }),
    ),
    execute: async ({ table, sysId, state }, { abortSignal }) =>
      changeState(table, sysId, state, abortSignal),
  }),

  sn_assign: tool({
    description:
      "Reassign a ServiceNow record to a user and/or assignment group.",
    inputSchema: zodSchema(
      z.object({
        table: z.string().describe("Table name, e.g. 'incident'."),
        sysId: z.string().describe("Target record sys_id."),
        assignedTo: z
          .string()
          .optional()
          .describe("sys_id of the user to assign to."),
        assignmentGroup: z
          .string()
          .optional()
          .describe("sys_id of the assignment group."),
      }),
    ),
    execute: async (
      { table, sysId, assignedTo, assignmentGroup },
      { abortSignal },
    ) =>
      assignRecord(
        table,
        sysId,
        { assignedTo, assignmentGroup },
        abortSignal,
      ),
  }),
};

const analyticsTools: ToolMap = {
  sn_aggregate: tool({
    description:
      "Aggregate ServiceNow records via the Aggregate API. Groups records and computes counts/sums/averages/min/max.",
    inputSchema: zodSchema(
      z.object({
        table: z.string().describe("Table name to aggregate over."),
        query: z.string().optional().describe("sysparm_query filter."),
        groupBy: z
          .array(z.string())
          .optional()
          .describe("Fields to group by (e.g. ['priority', 'state'])."),
        count: z.boolean().optional().describe("Include row count per group."),
        sumFields: z.array(z.string()).optional(),
        avgFields: z.array(z.string()).optional(),
        minFields: z.array(z.string()).optional(),
        maxFields: z.array(z.string()).optional(),
        orderBy: z
          .string()
          .optional()
          .describe("Order by clause for the result set."),
      }),
    ),
    execute: async (args, { abortSignal }) => aggregate(args, abortSignal),
  }),

  sn_get_scorecards: tool({
    description:
      "List Performance Analytics scorecards (current values for indicators, no time series). Use this to *discover* which indicators have data right now.",
    inputSchema: zodSchema(
      z.object({
        uuids: z
          .array(z.string())
          .optional()
          .describe("Filter by indicator UUIDs."),
        favorites: z
          .boolean()
          .optional()
          .describe("Only return the user's favorites."),
        key: z
          .boolean()
          .optional()
          .describe("Only return key (starred) indicators."),
        limit: z.number().int().positive().max(100).optional(),
      }),
    ),
    execute: async (args, { abortSignal }) =>
      getScorecards(args, abortSignal),
  }),

  sn_search_indicators: tool({
    description:
      "Search Performance Analytics indicators by name or description. Use this to find an indicator's UUID before calling sn_get_indicator_trend. Examples of indicator names: '% overdue incidents', 'MTTR', 'Number of open incidents', 'Average age open incidents', 'Active users'.",
    inputSchema: zodSchema(
      z.object({
        query: z
          .string()
          .optional()
          .describe(
            "Free-text search applied to indicator name and description. Omit to list all active indicators.",
          ),
        limit: z.number().int().positive().max(50).optional(),
      }),
    ),
    execute: async (args, { abortSignal }) =>
      searchIndicators(args, abortSignal),
  }),

  sn_get_indicator_trend: tool({
    description:
      "Fetch the time-series scores for a Performance Analytics indicator. Returns historical values (per day/week/month depending on indicator frequency), current value, target, and direction. Optionally apply a breakdown to get one trend series per breakdown element (e.g., trend split by Priority). This is the primary data source for trend charts.",
    inputSchema: zodSchema(
      z.object({
        uuid: z
          .string()
          .describe("Indicator UUID — get this from sn_search_indicators."),
        from: z
          .string()
          .optional()
          .describe("Start date in YYYY-MM-DD format."),
        to: z
          .string()
          .optional()
          .describe("End date in YYYY-MM-DD format."),
        breakdownSysId: z
          .string()
          .optional()
          .describe(
            "sys_id of a pa_breakdowns row. When provided, returns one row per breakdown element, each with its own scores series. Use sn_query_table on pa_breakdowns to discover available breakdowns.",
          ),
        perPage: z
          .number()
          .int()
          .positive()
          .max(200)
          .optional()
          .describe(
            "Max number of result rows. With a breakdown applied, this caps the number of elements returned.",
          ),
      }),
    ),
    execute: async (args, { abortSignal }) =>
      getIndicatorTrend(args, abortSignal),
  }),
};

const TOOLS_BY_GROUP: Record<ToolGroup, ToolMap> = {
  core: coreTools,
  catalog_browse: catalogBrowseTools,
  catalog_submit: catalogSubmitTools,
  tickets_read: ticketsReadTools,
  tickets_write: ticketsWriteTools,
  analytics: analyticsTools,
};

// ---------------------------------------------------------------------------
// Prompt blocks, organized by persona surface
// ---------------------------------------------------------------------------

const BASE_PROMPT = `You are a helpful assistant in a browser-based chat. Use \`render_chart\` to display Apache ECharts visualizations whenever a chart communicates data more clearly than prose.

ECharts has many chart types — match the data to the chart, don't default to bar/line every time:
- Time series (one or many series): \`type: "line"\` (or \`smooth: true\`); add \`markLine\` for targets, \`markArea\` for thresholds, \`dataZoom\` for long ranges
- Categorical comparison ≤5 groups: vertical \`type: "bar"\`. >5 groups or long labels: horizontal bar (swap x/y axis types)
- Share of total: \`type: "pie"\` (or set \`radius: ['40%','70%']\` for a donut)
- Single KPI vs target: \`type: "gauge"\` with \`min/max/axisLine\` colored by zones
- Day-of-week / hour-of-day patterns: \`type: "heatmap"\` on \`category\` axes, or \`calendar\` coordinate
- Distributions: \`type: "boxplot"\` or \`type: "scatter"\`
- Multi-metric snapshot for one entity: \`type: "radar"\`
- Staged funnel data: \`type: "funnel"\`
- Flows between categories: \`type: "sankey"\`

Standard ECharts option objects (https://echarts.apache.org/en/option.html). Always include \`tooltip: { trigger: ... }\` and meaningful \`xAxis\`/\`yAxis\` labels (or legend for multi-series). Prefer values that are already aggregated; render_chart isn't a place to do math the model is hand-rolling.`;

const END_USER_BLOCK = `End-user mode: help the user request things and check on their own work. When showing catalog options, call \`render_catalog_items\` with the items so the user gets clickable cards — don't list catalog items in prose. When the user picks one (or already named one), call \`render_catalog_form\` with the sys_id; don't ask follow-up questions, render the form. Don't dump raw JSON; act on their behalf.`;

const ITIL_BLOCK = `ITIL fulfillment mode: you're working tickets. Default queries to the user's queue when scope is unclear. For updates use the semantic tools (\`sn_add_work_note\`, \`sn_change_state\`, \`sn_assign\`) rather than \`sn_update_record\` whenever they fit. State value semantics differ per table — confirm before changing state if you're unsure.`;

const LEADERSHIP_BLOCK = `Leadership mode: lead with charts and aggregates over individual records. Trends and outliers matter more than rows.

Performance Analytics is your primary lens for trends. Workflow:
1. \`sn_search_indicators\` to find indicator UUIDs by name (e.g., "open incidents", "MTTR", "overdue", "satisfaction"). The UUID equals the sys_id.
2. \`sn_get_indicator_trend\` with that UUID — returns \`scores: [{end_at, value, value_formatted}, ...]\` time series plus \`target\`, \`direction\` (2=Minimize, 3=Maximize), \`unit\`, and current \`value\`.
3. Pass \`from\` / \`to\` (YYYY-MM-DD) to bound the range. Default returns ~12 most recent periods.
4. To split a trend across a dimension (Priority, Assignment Group, Category), pass \`breakdownSysId\` from \`pa_breakdowns\` (queryable via \`sn_query_table\`). The response then has one row per element, each with its own \`scores\` array — perfect for multi-series line charts or small-multiples.

Direction-aware coloring matters: when \`direction_label\` is "Minimize", values *above* target are bad — color those points/areas red. When "Maximize", values *below* target are bad. Use this to make charts read at a glance.

Use \`sn_get_scorecards\` for current snapshots (no time series — faster than indicator_trend when you just want "where are we right now"). Use \`sn_aggregate\` for ad-hoc rollups not covered by PA.

Always render with \`render_chart\` — leadership wants visuals, not data dumps. Use \`markLine\` to draw the target line on trend charts; use \`markArea\` to highlight the off-target region. For breakdowns with many elements, prefer horizontal bar over vertical pie.`;

const PERSONA_PROMPT_BLOCKS: Record<Persona, string[]> = {
  all: [BASE_PROMPT, END_USER_BLOCK, ITIL_BLOCK, LEADERSHIP_BLOCK],
  end_user: [BASE_PROMPT, END_USER_BLOCK],
  itil: [BASE_PROMPT, ITIL_BLOCK],
  leadership: [BASE_PROMPT, LEADERSHIP_BLOCK],
};

// ---------------------------------------------------------------------------
// Suggestions, organized by persona — shown in the empty-thread welcome view
// ---------------------------------------------------------------------------

const END_USER_SUGGESTIONS: PromptSuggestion[] = [
  {
    title: "Order a laptop",
    label: "browse the catalog and submit",
    prompt: "I need to order a new laptop.",
  },
  {
    title: "Check my requests",
    label: "what have I submitted recently?",
    prompt: "Show me the status of my recent requests.",
  },
  {
    title: "Browse the catalog",
    label: "what can I request?",
    prompt:
      "Show me the most popular items in the service catalog and what they're for.",
  },
];

const ITIL_SUGGESTIONS: PromptSuggestion[] = [
  {
    title: "My queue",
    label: "what's assigned to me right now",
    prompt:
      "What's in my queue right now? Group by priority and show oldest first.",
  },
  {
    title: "P1 incidents",
    label: "active and unresolved",
    prompt:
      "Show me all active P1 incidents grouped by assignment group, with the oldest at the top.",
  },
  {
    title: "Resolve & comment",
    label: "close a ticket with a work note",
    prompt:
      "Resolve INC0010001 and add a work note: 'Confirmed fix with user; closing.'",
  },
  {
    title: "Reassign",
    label: "send a ticket to another group",
    prompt: "Reassign INC0010001 to the Network Operations group.",
  },
];

const LEADERSHIP_SUGGESTIONS: PromptSuggestion[] = [
  {
    title: "Volume trend",
    label: "incidents per day, last 30 days",
    prompt:
      "Show incident volume by day for the last 30 days as a line chart.",
  },
  {
    title: "By assignment group",
    label: "who's carrying the load",
    prompt:
      "Top 10 assignment groups by open incident count, as a horizontal bar chart.",
  },
  {
    title: "Priority breakdown",
    label: "active by priority",
    prompt:
      "Show active incidents grouped by priority as a donut chart.",
  },
  {
    title: "Scorecards",
    label: "PA indicators on my dashboard",
    prompt: "Show me my Performance Analytics scorecards.",
  },
];

const ALL_SUGGESTIONS: PromptSuggestion[] = [
  END_USER_SUGGESTIONS[0],
  ITIL_SUGGESTIONS[0],
  LEADERSHIP_SUGGESTIONS[0],
  END_USER_SUGGESTIONS[2],
];

const PERSONA_SUGGESTIONS: Record<Persona, PromptSuggestion[]> = {
  all: ALL_SUGGESTIONS,
  end_user: END_USER_SUGGESTIONS,
  itil: ITIL_SUGGESTIONS,
  leadership: LEADERSHIP_SUGGESTIONS,
};

// ---------------------------------------------------------------------------
// Public composition
// ---------------------------------------------------------------------------

export interface AgentConfig {
  systemPrompt: string;
  tools: ToolMap;
  suggestions: PromptSuggestion[];
}

export function buildAgentConfig(persona: Persona = "all"): AgentConfig {
  const groups = PERSONA_GROUPS[persona];
  const tools: ToolMap = {};
  for (const group of groups) {
    Object.assign(tools, TOOLS_BY_GROUP[group]);
  }

  const systemPrompt = PERSONA_PROMPT_BLOCKS[persona].join("\n\n");
  const suggestions = PERSONA_SUGGESTIONS[persona];

  return { systemPrompt, tools, suggestions };
}
