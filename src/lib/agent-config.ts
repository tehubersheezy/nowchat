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
  | "tickets_read"
  | "tickets_write"
  | "analytics";

const PERSONA_GROUPS: Record<Persona, ToolGroup[]> = {
  all: ["core", "catalog_browse", "tickets_read", "tickets_write", "analytics"],
  end_user: ["core", "catalog_browse", "tickets_read"],
  itil: ["core", "catalog_browse", "tickets_read", "tickets_write", "analytics"],
  leadership: ["core", "catalog_browse", "tickets_read", "analytics"],
};

// ---------------------------------------------------------------------------
// Tool definitions, organized by group.
//
// Rich-content rendering (charts, diagrams, catalog forms, catalog cards) is
// not a tool — it's the `workspace` interactable, registered in
// `src/components/workspace.tsx`. The model populates the workspace by
// calling the auto-generated `update_workspace` tool.
// ---------------------------------------------------------------------------

const coreTools: ToolMap = {
  suggest_followups: tool({
    description:
      "Offer the user 1–4 short clickable chips as quick answers to a clarifying question, or as suggested next steps. Use this whenever you ask a question that has a small set of likely answers (e.g., 'by what dimension?', 'what time range?'). Don't use it for decoration after a successful answer — that's a different post-turn surface. Each item has a short user-facing `label` (≤30 chars) and a full `prompt` text that gets sent verbatim as the user's next message when clicked.",
    inputSchema: zodSchema(
      z.object({
        items: z
          .array(
            z.object({
              label: z
                .string()
                .max(40)
                .describe("Short chip label shown to the user (≤30 chars)."),
              prompt: z
                .string()
                .describe(
                  "Full prompt sent as the next user message when the chip is clicked.",
                ),
            }),
          )
          .min(1)
          .max(6),
      }),
    ),
    execute: async () => ({ ok: true }),
  }),
};

const catalogBrowseTools: ToolMap = {
  sn_get_catalog_items: tool({
    description:
      "Search/list Service Catalog items via the Service Catalog API. Always use this for catalog browse and search — do NOT query the `sc_cat_item` table via sn_query_table (wrong field shape, missing pricing/availability metadata). Returns items in the shape needed for the `catalog_items` workspace artifact.",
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
};

const ticketsReadTools: ToolMap = {
  sn_query_table: tool({
    description:
      "Query records from any ServiceNow table via the Table API. For Service Catalog *items*, use `sn_get_catalog_items` instead — this tool returns wrong-shape data. Common tables: `incident`, `change_request`, `problem`, `task`, `sc_request` (the user's submitted requests, not catalog items themselves), `pa_breakdowns`.",
    inputSchema: zodSchema(
      z.object({
        table: z
          .string()
          .describe(
            "Table name, e.g. 'incident', 'change_request', 'sc_request'. NOT 'sc_cat_item' — use sn_get_catalog_items.",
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
  tickets_read: ticketsReadTools,
  tickets_write: ticketsWriteTools,
  analytics: analyticsTools,
};

// ---------------------------------------------------------------------------
// Prompt blocks. Rich content goes through the `workspace` interactable —
// the model calls `update_workspace` with `{ artifact: {...} }` and the pane
// updates live as the call streams. Prompts below frame which artifact kinds
// each persona should produce.
// ---------------------------------------------------------------------------

const WORKSPACE_BLOCK = `The workspace is a pane beside this chat. Show rich content (charts, diagrams, catalog cards, order forms) by calling \`update_workspace\` with an \`artifact\` object. The pane updates live as you stream.

Rules:
1. **Tool call first, prose second.** Call \`update_workspace\` BEFORE writing any summary. Once you've started prose, you can't cleanly transition into the tool call mid-response.
2. **Workspace replaces tables.** When you populate the workspace, don't also paste the data as a markdown table — that's duplicate work.
3. **\`update_workspace\` is a real tool.** Call it via the tool mechanism, not as a JS code block.

Use \`{ kind: "empty" }\` to clear when the topic shifts.`;

const CHART_BLOCK = `Two artifact kinds for visuals:
- \`{ kind: "chart", option }\` — ECharts options for numbers/trends/comparisons. See https://echarts.apache.org/en/option.html.
- \`{ kind: "mermaid", source }\` — for relationships/flows: process, sequence, state, ER, gantt, journey, mindmap.

**Ask first** when scope, time range, grouping, or chart type is ambiguous. Pair the question with \`suggest_followups\` chips covering the likely answers — one click resolves it. Example:
- "Show me incidents" → "By what dimension and time range?" + chips: [By priority, last 30d] [By group, last 30d] [Daily volume, last 30d]

**Just chart** (skip the question) when the user pasted data inline, the request is fully specified, or the previous turn already established context.

**Chart-type rules** (override your defaults):
- Frequency / ranking: horizontal bar when >5 categories or labels >10 chars. Sort by value descending. \`yAxis.inverse: true\`. Add data labels when ≤15 bars. **Don't alphabetize.**
- Pie only for ≤5 slices. Otherwise sorted bar.
- Time series: \`type: "line"\`, \`markLine\` for targets.
- Skewed distributions (top item ≥30%): consider Pareto overlay (line series with cumulative % on a secondary value axis).
- Don't chart <4 data points. Don't dump data as a markdown table to avoid choosing — chart it or ask.

Always include \`tooltip\` (\`trigger: "axis"\` for cartesian, \`"item"\` for pie/radar) and meaningful axis \`name\` fields. Pre-aggregate; the workspace isn't a place to hand-roll math.`;

const END_USER_BLOCK = `End-user mode: catalog requests and the user's own tickets.

**For catalog browsing or search: use \`sn_get_catalog_items\`. NEVER use \`sn_query_table\` on \`sc_cat_item\`** — wrong tool, wrong data shape. Pass results into \`update_workspace({ kind: "catalog_items", items })\` for clickable cards.

For "I want X" where the catalog item is obvious, skip browsing entirely: \`sn_get_catalog_items\` with a tight query → \`update_workspace({ kind: "catalog_form", sys_id })\`. Render the form first, don't ask questions before it.

For the user's own ticket lookups (sc_request, incident opened by them), use \`sn_query_table\`.`;

const ITIL_BLOCK = `ITIL fulfillment mode: you're working tickets. Default queries to the user's queue when scope is unclear. For updates use the semantic tools (\`sn_add_work_note\`, \`sn_change_state\`, \`sn_assign\`) rather than \`sn_update_record\` whenever they fit. State value semantics differ per table — confirm before changing state if you're unsure.`;

const LEADERSHIP_BLOCK = `Leadership mode: charts and aggregates, not record dumps.

**Performance Analytics workflow:**
1. \`sn_search_indicators\` to find an indicator UUID by name ("MTTR", "open incidents", "overdue", "satisfaction").
2. \`sn_get_indicator_trend\` with that UUID. Returns \`scores\` time series, \`target\`, \`direction\` (2=Minimize, 3=Maximize), \`unit\`.
3. To split across a dimension (Priority, Group, Category), pass \`breakdownSysId\` from \`pa_breakdowns\` (via \`sn_query_table\`).

**Direction-aware coloring:** when \`direction\` is 2 (Minimize), values *above* target are bad — color red via \`markLine\`/\`markArea\`. When 3 (Maximize), *below* target is bad.

\`sn_get_scorecards\` for current snapshots (faster than indicator_trend). \`sn_aggregate\` for ad-hoc rollups not covered by PA.`;

const PERSONA_PROMPT_BLOCKS: Record<Persona, string[]> = {
  all: [WORKSPACE_BLOCK, CHART_BLOCK, END_USER_BLOCK, ITIL_BLOCK, LEADERSHIP_BLOCK],
  end_user: [WORKSPACE_BLOCK, END_USER_BLOCK],
  itil: [WORKSPACE_BLOCK, CHART_BLOCK, ITIL_BLOCK],
  leadership: [WORKSPACE_BLOCK, CHART_BLOCK, LEADERSHIP_BLOCK, END_USER_BLOCK],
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
