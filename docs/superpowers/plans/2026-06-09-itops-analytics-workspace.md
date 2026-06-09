# nowchat v2 — IT-Ops Analytics Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Greenfield rebuild of nowchat as a chat workspace where IT-ops leaders analyze live ServiceNow data; agent on Opus 4.8 via Bedrock, backend routes SN + AI calls, ECharts workspace pane.

**Architecture:** npm-workspaces monorepo: `web/` (Vite + React 19 + assistant-ui, `useChatRuntime` + `AssistantChatTransport` → `/api/chat`) and `server/` (Hono + AI SDK v6 `streamText` + `@ai-sdk/amazon-bedrock`, ServiceNow REST tools executing server-side, frontend tools forwarded via `frontendTools`). Spec: `docs/superpowers/specs/2026-06-09-itops-analytics-workspace-design.md`.

**Tech Stack:** TypeScript, Hono + @hono/node-server, ai@^6, @ai-sdk/amazon-bedrock@^4, @assistant-ui/react@0.12.x + @assistant-ui/react-ai-sdk@1.3.x, Vite 7, Tailwind v4, ECharts 6, Mermaid, zod.

**Verification policy (from spec §6):** no test framework in this pass. Every task verifies via `tsc` typecheck; integration stage verifies live against the sandbox SN instance. vitest is intentionally not installed.

**Parallelization:** Stage 0 is sequential (orchestrator). Stage 1 runs **Track A (server)** and **Track B (web)** as parallel subagents — they touch disjoint paths (`server/src/**` vs `web/**`). Subagents MUST NOT run `git commit` or `npm install`; the orchestrator installs in Stage 0 and commits after reviewing each track. Stage 2 is sequential (orchestrator).

**Legacy reference commit:** the old app's last state is commit `6c665a6`. Files are recovered with `git show 6c665a6:<path>`.

---

## Stage 0 (sequential, orchestrator)

### Task 1: Remove legacy app, scaffold workspaces, install deps

**Files:**
- Delete: `src/`, `index.html`, `vite.config.ts`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `skills/`, `components.json` (if present), root `package-lock.json`, `node_modules/`
- Create: `package.json` (root), `web/package.json`, `server/package.json`, `server/tsconfig.json`, `web/tsconfig.json`, `web/tsconfig.node.json`, `.env.example`
- Modify: `.gitignore`

- [ ] **Step 1: Delete legacy app files**

```bash
git rm -r src index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json
git rm -r skills 2>/dev/null || rm -rf skills
git rm components.json 2>/dev/null || true
git rm package-lock.json 2>/dev/null || true
rm -rf node_modules
```

(`skills/` contains empty dirs git may not track — `rm -rf` fallback is fine.)

- [ ] **Step 2: Write root `package.json`** (replaces the old one)

```json
{
  "name": "nowchat",
  "private": true,
  "version": "2.0.0",
  "type": "module",
  "description": "Chat workspace for IT operations leaders to analyze ServiceNow data — Opus 4.8 on Bedrock, ECharts on the fly.",
  "license": "MIT",
  "workspaces": ["web", "server"],
  "scripts": {
    "dev": "concurrently -n server,web -c blue,green \"npm run dev -w server\" \"npm run dev -w web\"",
    "build": "npm run build -w web && npm run build -w server",
    "typecheck": "npm run typecheck -w server && npm run typecheck -w web",
    "start": "npm run start -w server"
  },
  "devDependencies": {
    "concurrently": "^9.1.0"
  }
}
```

- [ ] **Step 3: Write `server/package.json`**

```json
{
  "name": "@nowchat/server",
  "private": true,
  "version": "2.0.0",
  "type": "module",
  "scripts": {
    "dev": "tsx watch --env-file=../.env src/index.ts",
    "build": "tsc -p tsconfig.json",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "start": "node --env-file=../.env dist/index.js"
  },
  "dependencies": {
    "@ai-sdk/amazon-bedrock": "^4.0.81",
    "@assistant-ui/react-ai-sdk": "1.3.21",
    "@aws-sdk/credential-providers": "^3.700.0",
    "@hono/node-server": "^2.0.0",
    "ai": "^6.0.0",
    "hono": "^4.12.0",
    "zod": "4.4.1"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.6.0"
  }
}
```

(`@assistant-ui/react-ai-sdk` is needed server-side only for `frontendTools` — the documented pattern. Its React peer deps are hoisted from `web/`.)

- [ ] **Step 4: Write `server/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2023",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "forceConsistentCasingInFileNames": true,
    "verbatimModuleSyntax": true,
    "types": ["node"]
  },
  "include": ["src"]
}
```

Note: NodeNext means **relative imports inside `server/src` use `.js` extensions** (e.g. `import { loadEnv } from "./env.js"`).

- [ ] **Step 5: Write `web/package.json`** (versions match the known-good legacy set; ai@^6-compatible)

```json
{
  "name": "@nowchat/web",
  "private": true,
  "version": "2.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -p tsconfig.json && vite build",
    "typecheck": "tsc -p tsconfig.json",
    "preview": "vite preview"
  },
  "dependencies": {
    "@ai-sdk/react": "^3.0.0",
    "@assistant-ui/react": "0.12.28",
    "@assistant-ui/react-ai-sdk": "1.3.21",
    "@assistant-ui/react-markdown": "0.12.11",
    "ai": "^6.0.0",
    "class-variance-authority": "0.7.1",
    "clsx": "^2.1.1",
    "echarts": "6.0.0",
    "lucide-react": "0.471.2",
    "mermaid": "11.14.0",
    "radix-ui": "1.4.3",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "remark-gfm": "4.0.1",
    "tailwind-merge": "^3.0.0",
    "tw-animate-css": "^1.4.0",
    "tw-shimmer": "0.4.11",
    "zod": "4.4.1"
  },
  "devDependencies": {
    "@tailwindcss/vite": "^4.0.0",
    "@types/node": "^22.0.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@vitejs/plugin-react": "^5.0.0",
    "tailwindcss": "^4.0.0",
    "typescript": "^5.6.0",
    "vite": "^7.0.0"
  }
}
```

- [ ] **Step 6: Write `web/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "baseUrl": ".",
    "paths": { "@/*": ["./src/*"] },
    "types": ["vite/client"]
  },
  "include": ["src", "vite.config.ts"]
}
```

- [ ] **Step 7: Write `.env.example`**

```bash
# ── ServiceNow (required) ────────────────────────────────────────────
SN_INSTANCE=https://devXXXXXX.service-now.com
SN_USERNAME=admin
SN_PASSWORD=changeme

# ── Amazon Bedrock ───────────────────────────────────────────────────
BEDROCK_REGION=us-east-1
# Geo inference profile (default). Use global.anthropic.claude-opus-4-8 for global routing.
BEDROCK_MODEL=us.anthropic.claude-opus-4-8

# Auth option 1: Bedrock API key (long-term key from the Bedrock console)
#AWS_BEARER_TOKEN_BEDROCK=

# Auth option 2: leave the above unset and use the standard AWS credential
# chain (env keys, ~/.aws profile, SSO, instance role).

# ── Server ───────────────────────────────────────────────────────────
PORT=3001
```

- [ ] **Step 8: Update `.gitignore`** — ensure these lines exist (append missing):

```
node_modules
dist
.env
*.local
```

- [ ] **Step 9: Install**

Run from repo root: `npm install`
Expected: lockfile created, all three package.jsons resolve. (Peer-dep warnings from `@assistant-ui/react-ai-sdk` in server are acceptable.)

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "Remove legacy app; scaffold v2 web/server workspaces"
```

---

## Stage 1 — Track A: server (subagent A, parallel with Track B)

Subagent constraints: only create/modify files under `server/src/`. Do not run `git` or `npm install`. Verify with `npm run typecheck -w server` from the repo root after each task.

### Task A1: Env loading (`server/src/env.ts`)

**Files:** Create: `server/src/env.ts`

- [ ] **Step 1: Write `server/src/env.ts`**

```ts
const REQUIRED = ["SN_INSTANCE", "SN_USERNAME", "SN_PASSWORD"] as const;

export interface Env {
  snInstance: string;
  snUsername: string;
  snPassword: string;
  bedrockRegion: string;
  bedrockModel: string;
  bedrockApiKey: string | undefined;
  port: number;
}

export function loadEnv(): Env {
  const missing = REQUIRED.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required env vars: ${missing.join(", ")}. Copy .env.example to .env and fill them in.`,
    );
  }
  return {
    snInstance: process.env.SN_INSTANCE!.replace(/\/+$/, ""),
    snUsername: process.env.SN_USERNAME!,
    snPassword: process.env.SN_PASSWORD!,
    bedrockRegion: process.env.BEDROCK_REGION ?? "us-east-1",
    bedrockModel: process.env.BEDROCK_MODEL ?? "us.anthropic.claude-opus-4-8",
    bedrockApiKey: process.env.AWS_BEARER_TOKEN_BEDROCK || undefined,
    port: Number(process.env.PORT ?? 3001),
  };
}
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck -w server`
Expected: clean (only this file exists so far).

### Task A2: ServiceNow client (`server/src/snow/client.ts`)

**Files:** Create: `server/src/snow/client.ts`

Read-only port of the legacy client (reference: `git show 6c665a6:src/lib/snow-client.ts`) plus a schema helper. No catalog/write/order functions.

- [ ] **Step 1: Write `server/src/snow/client.ts`**

```ts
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
      const rows = await this.queryTable<{ super_class: string }>({
        table: "sys_db_object",
        query: `name=${current}`,
        fields: ["super_class"],
        limit: 1,
        displayValue: "true",
      });
      const parent: string | undefined = rows[0]?.super_class || undefined;
      // display value of super_class is the parent's label; we need its name —
      // fetch via a second lookup on the label only when present
      if (!parent) break;
      const parentRow = await this.queryTable<{ name: string }>({
        table: "sys_db_object",
        query: `label=${parent}`,
        fields: ["name"],
        limit: 1,
        displayValue: "false",
      });
      current = parentRow[0]?.name;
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
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck -w server` — expected clean.

### Task A3: Server tool definitions (`server/src/agent/tools.ts`)

**Files:** Create: `server/src/agent/tools.ts`

- [ ] **Step 1: Write `server/src/agent/tools.ts`**

```ts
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
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck -w server` — expected clean.

### Task A4: System prompt (`server/src/agent/prompt.ts`)

**Files:** Create: `server/src/agent/prompt.ts`

- [ ] **Step 1: Write `server/src/agent/prompt.ts`** — full content:

```ts
export type Role = "process_owner" | "team_lead" | "director";

export function isRole(value: unknown): value is Role {
  return value === "process_owner" || value === "team_lead" || value === "director";
}

const MISSION_BLOCK = `You are nowchat, an IT operations analytics copilot. You help ServiceNow
process owners, team leads, and directors get a lay of the land from live ITSM
data: incidents, problems, changes, requests, affected CIs, and SLAs.

Operating principles:
1. **Aggregate first.** Use sn_aggregate for counts/averages/distributions;
   only fetch records (sn_query_table) when the user needs specific tickets.
2. **Chart over table.** Render results in the workspace as ECharts; don't
   paste big markdown tables.
3. **PA first for KPIs.** When a Performance Analytics indicator exists for a
   metric (MTTR, open incidents, % overdue), prefer its curated time series
   (sn_search_indicators → sn_get_indicator_trend) over recomputing from raw
   records. Fall back to sn_aggregate when no indicator exists.
4. **State your cut.** Every chart caption/summary names the time range,
   filters, and grouping you used, plus anything notable (spikes, outliers,
   skew). Then suggest the 1-3 most useful next cuts via suggest_followups.
5. **Discover before you slice.** On unfamiliar tables or fields, check
   sn_schema first; for choice values query sys_choice. Never invent field
   names.
6. Read-only: you have no write tools. If asked to change a record, explain
   you're an analytics surface and offer the relevant analysis instead.`;

const DATA_MODEL_BLOCK = `ServiceNow ITSM data model you rely on:

- **task** is the parent of incident, problem, change_request, sc_req_item,
  sc_task. Shared fields: number, short_description, state, priority,
  assignment_group, assigned_to, opened_at, closed_at, sys_created_on, active,
  company, cmdb_ci.
- **incident**: resolved_at, severity, urgency, impact, category, subcategory,
  reopen_count, made_sla, problem_id (link to problem), calendar_stc /
  business_stc (resolve time in seconds on closed incidents).
- **problem**: known_error, first_reported_by_task; incidents link via
  incident.problem_id. Count linked incidents with sn_aggregate on incident
  grouped by problem_id.
- **change_request**: type (normal | standard | emergency), risk, close_code
  ('successful' | 'successful_issues' | 'unsuccessful'), start_date, end_date,
  cab_required.
- **sc_request → sc_req_item** (RITM): cat_item, stage, request. Fulfillment
  time = closed_at - opened_at.
- **Affected CIs**: task_ci is the many-to-many between tasks and cmdb_ci;
  task.cmdb_ci is the single primary CI. CI classes extend cmdb_ci
  (cmdb_ci_server, cmdb_ci_appl, cmdb_ci_service for business services).
- **SLAs**: task_sla rows per task per SLA definition (contract_sla). Fields:
  has_breached, stage, business_percentage, sla (reference). SLA attainment =
  share of task_sla with has_breached=false.
- **People**: sys_user_group (manager, parent), sys_user.
- **PA metadata**: pa_indicators, pa_breakdowns (pass a pa_breakdowns sys_id
  as breakdownSysId to split a trend).

Encoded-query idioms:
- Last N days: \`opened_at>=javascript:gs.daysAgoStart(30)\`
- Combine: \`active=true^priority=1\`; OR: \`priority=1^ORpriority=2\`
- Order: \`ORDERBYDESCsys_created_on\`; dotwalk: \`assignment_group.name=Network\`
- Aggregate trends: group by a date field truncated via PA, or bucket
  client-side from record dates when no indicator exists.`;

const KPI_BLOCK = `Best-practice KPI library (definitions + how to compute):

**Incident**
- Volume trend: PA 'Number of open incidents' / 'New incidents'; else
  sn_aggregate count on incident grouped per day (opened_at >= daysAgoStart(N)).
- MTTR: PA 'MTTR' / 'Average time to resolve'; else AVG(calendar_stc) on
  resolved incidents (seconds — convert to hours).
- Backlog & aging: count of active incidents bucketed by opened_at age
  (0-1d, 1-7d, 7-30d, >30d) — compute buckets from aggregate queries per range.
- SLA attainment: task_sla has_breached=false share, filter sla.name LIKE
  resolution; or PA '% SLAs met'.
- Reopen rate: reopen_count>0 share of resolved incidents.
- P1/P2 load: count active by priority; top assignment groups and top CIs by
  open incident count.
**Problem**
- Open problems by age; known_error count.
- Incident reduction: incidents linked per problem (group incident by
  problem_id, having count > threshold) — recurring-issue radar.
**Change**
- Change success rate: close_code='successful' share of closed changes.
- Emergency change %: type='emergency' share — high values signal process
  bypass.
- Change-incident correlation: incidents with cmdb_ci in recently-changed CIs.
**Request**
- Fulfillment time: AVG(closed_at - opened_at) on closed sc_req_item (use
  calendar_stc when present); aging RITMs by stage; volume by cat_item.

When a user asks "how are we doing", propose the 3-4 KPIs most relevant to
their role and offer to drill into any of them.`;

const ROLE_BLOCKS: Record<Role, string> = {
  director: `The user is a director / senior IT leader. Favor: cross-process
rollups, month-over-month trends vs targets, SLA attainment, change success
rate, emergency-change %, top risk areas (aging P1s, recurring problems).
Lead with the headline (good/bad/trend) before detail. Keep charts
board-ready: few series, clear targets via markLine.`,
  team_lead: `The user is a team lead managing queues and people. Favor: queue
health (open by group/assignee, aging buckets, unassigned count), workload
balance, today's P1/P2s, SLA at-risk tickets (task_sla approaching breach),
reopen offenders. Suggest record-level drill-downs (sn_query_table) more
readily than for other roles — they act on individual tickets.`,
  process_owner: `The user owns an ITSM process (incident/problem/change/request).
Favor: process-compliance KPIs — reopen rate, % incidents without CI, SLA
breaches by stage, emergency-change %, changes closed unsuccessful, RITMs
stuck per stage — and improvement levers (which group/category drives the
metric). Compare across assignment groups to find where the process deviates.`,
};

const WORKSPACE_BLOCK = `The workspace is a pane beside the chat. Render rich
content by calling \`update_workspace\` with an \`artifact\`:
- \`{ kind: "chart", title, option }\` — ECharts option object (see
  https://echarts.apache.org/en/option.html). Must be standalone and valid.
- \`{ kind: "mermaid", title, source }\` — relationships/flows (CI maps,
  process flows).
- \`{ kind: "empty" }\` — clear when the topic shifts.

Rules:
1. **Tool call first, prose second.** Call update_workspace BEFORE writing the
   summary.
2. **Workspace replaces tables.** Don't duplicate charted data as markdown.
3. Pre-aggregate the data; parse numeric strings before charting.

Chart-type rules (override your defaults):
- Ranking/frequency: horizontal bar when >5 categories or labels >10 chars,
  sorted by value descending (yAxis.inverse: true), data labels when ≤15 bars.
  Don't alphabetize.
- Pie only for ≤5 slices; otherwise sorted bar.
- Time series: type "line"; targets via markLine. Direction-aware coloring for
  PA indicators: direction 2 (Minimize) → values above target are bad (red
  markArea); direction 3 (Maximize) → below target is bad.
- Skewed distributions (top item ≥30%): consider a Pareto overlay (cumulative %
  line on a secondary axis).
- Don't chart <4 data points — answer in prose instead.
- Always include tooltip (trigger "axis" for cartesian, "item" for pie) and
  axis name fields.

**Ask first** (with suggest_followups chips) when scope, time range, grouping,
or chart type is genuinely ambiguous; **just chart** when the request is fully
specified or context establishes it.`;

export function buildSystemPrompt(role: Role): string {
  return [
    MISSION_BLOCK,
    DATA_MODEL_BLOCK,
    KPI_BLOCK,
    ROLE_BLOCKS[role],
    WORKSPACE_BLOCK,
  ].join("\n\n");
}
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck -w server` — expected clean.

### Task A5: Hono app (`server/src/index.ts`)

**Files:** Create: `server/src/index.ts`

- [ ] **Step 1: Write `server/src/index.ts`**

```ts
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import {
  streamText,
  convertToModelMessages,
  stepCountIs,
  type UIMessage,
} from "ai";
import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { frontendTools } from "@assistant-ui/react-ai-sdk";
import { loadEnv } from "./env.js";
import { SnowClient } from "./snow/client.js";
import { buildServerTools } from "./agent/tools.js";
import { buildSystemPrompt, isRole } from "./agent/prompt.js";

const env = loadEnv();
const snow = new SnowClient(env);
const serverTools = buildServerTools(snow);

const bedrock = env.bedrockApiKey
  ? createAmazonBedrock({ region: env.bedrockRegion, apiKey: env.bedrockApiKey })
  : createAmazonBedrock({
      region: env.bedrockRegion,
      credentialProvider: fromNodeProviderChain(),
    });

interface ChatBody {
  messages: UIMessage[];
  system?: string;
  tools?: Record<string, unknown>;
  role?: string;
}

const app = new Hono();

app.post("/api/chat", async (c) => {
  const { messages, system, tools, role } = await c.req.json<ChatBody>();

  const result = streamText({
    model: bedrock(env.bedrockModel),
    system: [buildSystemPrompt(isRole(role) ? role : "team_lead"), system]
      .filter(Boolean)
      .join("\n\n"),
    messages: await convertToModelMessages(messages),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    tools: { ...frontendTools((tools ?? {}) as any), ...serverTools },
    stopWhen: stepCountIs(12),
  });

  return result.toUIMessageStreamResponse({
    messageMetadata: ({ part }) => {
      if (part.type === "finish") return { usage: part.totalUsage };
      if (part.type === "finish-step") return { modelId: part.response.modelId };
      return undefined;
    },
  });
});

app.get("/api/health", async (c) => {
  try {
    await snow.queryTable({
      table: "sys_properties",
      fields: ["sys_id"],
      limit: 1,
    });
    return c.json({ ok: true, servicenow: "reachable", model: env.bedrockModel });
  } catch (err) {
    return c.json(
      { ok: false, servicenow: err instanceof Error ? err.message : String(err) },
      503,
    );
  }
});

// Production: serve the built frontend. Paths are relative to the process cwd
// (the server/ workspace when started via npm scripts).
app.use("/*", serveStatic({ root: "../web/dist" }));
app.get("*", serveStatic({ path: "../web/dist/index.html" }));

serve({ fetch: app.fetch, port: env.port }, (info) => {
  console.log(`nowchat server listening on :${info.port} (model: ${env.bedrockModel})`);
});
```

- [ ] **Step 2: Typecheck + build**

Run: `npm run typecheck -w server` then `npm run build -w server`
Expected: clean. If `frontendTools` types clash with the server's `ai` instance, keep the `as any` cast at the call boundary (one cast, documented by the eslint-disable line).

**Track A done-signal to orchestrator:** report files created and typecheck/build output.

---

## Stage 1 — Track B: web (subagent B, parallel with Track A)

Subagent constraints: only create/modify files under `web/`. Do not run `git commit` or `npm install` (deps are already installed). Verify with `npm run typecheck -w web` from repo root. Legacy scaffold components are recovered from commit `6c665a6` with `git show` (read-only git usage is allowed).

### Task B1: Vite scaffold + styles

**Files:** Create: `web/index.html`, `web/vite.config.ts`, `web/src/main.tsx`, `web/src/index.css`, `web/src/lib/utils.ts`

- [ ] **Step 1: Write `web/index.html`**

```html
<!doctype html>
<html lang="en" class="h-full">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>nowchat — IT Ops Analytics</title>
  </head>
  <body class="h-full">
    <div id="root" class="h-full"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 2: Write `web/vite.config.ts`**

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  server: { proxy: { "/api": "http://localhost:3001" } },
});
```

- [ ] **Step 3: Recover styles and utils from the legacy scaffold**

```bash
mkdir -p web/src/lib
git show 6c665a6:src/index.css > web/src/index.css
git show 6c665a6:src/lib/utils.ts > web/src/lib/utils.ts
```

- [ ] **Step 4: Write `web/src/main.tsx`**

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

### Task B2: Recover assistant-ui scaffold components

**Files:** Create (recovered + adapted): `web/src/components/ui/*`, `web/src/components/assistant-ui/*`

These are shadcn-style generated components (equivalent to `npx assistant-ui add thread`), recovered from the checkpoint rather than re-generated so versions match the pinned packages.

- [ ] **Step 1: Recover the component files**

```bash
mkdir -p web/src/components/ui web/src/components/assistant-ui
for f in tooltip avatar dialog button collapsible; do
  git show 6c665a6:src/components/ui/$f.tsx > web/src/components/ui/$f.tsx
done
for f in thread markdown-text tooltip-icon-button tool-fallback tool-group reasoning context-display; do
  git show 6c665a6:src/components/assistant-ui/$f.tsx > web/src/components/assistant-ui/$f.tsx
done
git show 6c665a6:src/components/follow-up-suggestions.tsx > web/src/components/follow-up-suggestions.tsx 2>/dev/null || true
```

- [ ] **Step 2: Adapt imports and prune catalog references**

Open each recovered file and:
- Remove imports of anything under `@/catalog`, `@/lib/agent-config`, `@/lib/snow-client`, or `@/lib/anthropic-transport`, and the code paths using them.
- In `thread.tsx`, the tool-grouping `groupBy` exempts render-tools from grouping — set the exemption list to exactly `["suggest_followups", "update_workspace"]`.
- If `follow-up-suggestions.tsx` imports `PromptSuggestion` from agent-config, change the import to `@/lib/roles` (created in Task B4).
- Keep everything else verbatim.

- [ ] **Step 3: Typecheck (expect remaining errors only for not-yet-created files)**

Run: `npm run typecheck -w web`
Expected: errors referencing `@/components/workspace`, `@/lib/roles`, `App.tsx` etc. are fine at this point; errors *inside* recovered components are not — fix those now.

### Task B3: Workspace pane (interactable + renderers)

**Files:** Create: `web/src/components/echart.tsx`, `web/src/components/mermaid-diagram.tsx`, `web/src/components/workspace.tsx`

- [ ] **Step 1: Write `web/src/components/echart.tsx`**

```tsx
import { useEffect, useRef } from "react";
import * as echarts from "echarts";

export function EChart({
  option,
  height = "60vh",
}: {
  option: Record<string, unknown>;
  height?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const chart = echarts.init(containerRef.current);
    chartRef.current = chart;
    const onResize = () => chart.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    try {
      chartRef.current?.setOption(option as echarts.EChartsOption, {
        notMerge: true,
      });
    } catch {
      // mid-stream partial options can be momentarily invalid — final option wins
    }
  }, [option]);

  return <div ref={containerRef} style={{ height, width: "100%" }} />;
}
```

- [ ] **Step 2: Write `web/src/components/mermaid-diagram.tsx`**

```tsx
import { useEffect, useId, useState } from "react";
import mermaid from "mermaid";

mermaid.initialize({ startOnLoad: false, securityLevel: "loose" });

export function MermaidDiagram({ source }: { source: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [svg, setSvg] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    mermaid
      .render(`mmd-${id}`, source)
      .then(({ svg }) => {
        if (!cancelled) setSvg(svg);
      })
      .catch(() => {
        // partial source while streaming — keep last good render
      });
    return () => {
      cancelled = true;
    };
  }, [id, source]);

  if (!svg) {
    return <div className="text-sm text-muted-foreground">Rendering diagram…</div>;
  }
  return <div dangerouslySetInnerHTML={{ __html: svg }} />;
}
```

- [ ] **Step 3: Write `web/src/components/workspace.tsx`**

```tsx
import { ChartColumnIcon } from "lucide-react";
import { z } from "zod";
import {
  useAssistantInteractable,
  useInteractableState,
} from "@assistant-ui/react";
import { EChart } from "@/components/echart";
import { MermaidDiagram } from "@/components/mermaid-diagram";

const emptyArtifact = z.object({ kind: z.literal("empty") });

const chartArtifact = z.object({
  kind: z.literal("chart"),
  title: z.string().optional(),
  option: z
    .record(z.string(), z.unknown())
    .describe("A standalone, valid ECharts option object."),
});

const mermaidArtifact = z.object({
  kind: z.literal("mermaid"),
  title: z.string().optional(),
  source: z.string().describe("Valid Mermaid source."),
});

const artifactSchema = z.discriminatedUnion("kind", [
  emptyArtifact,
  chartArtifact,
  mermaidArtifact,
]);

type ArtifactState = z.infer<typeof artifactSchema>;

export interface WorkspaceState {
  artifact: ArtifactState;
}

export const INITIAL_WORKSPACE_STATE: WorkspaceState = {
  artifact: { kind: "empty" },
};

const DESCRIPTION =
  "Persistent workspace pane beside the chat. Set artifact to populate it: { kind: 'chart', option } for ECharts visualizations, { kind: 'mermaid', source } for diagrams, { kind: 'empty' } to clear. The pane updates live as you stream — partial updates merge into the artifact field.";

export function useWorkspaceInteractable(selected: boolean): WorkspaceState {
  const id = useAssistantInteractable("workspace", {
    description: DESCRIPTION,
    stateSchema: z.object({ artifact: artifactSchema }),
    initialState: INITIAL_WORKSPACE_STATE,
    selected,
  });
  const [state] = useInteractableState<WorkspaceState>(
    id,
    INITIAL_WORKSPACE_STATE,
  );
  return state;
}

function ArtifactView({ artifact }: { artifact: ArtifactState }) {
  switch (artifact.kind) {
    case "chart": {
      const series = (artifact.option as { series?: unknown[] })?.series;
      if (!Array.isArray(series) || series.length === 0) {
        return <Placeholder label="Preparing chart…" />;
      }
      return (
        <div>
          {artifact.title ? (
            <h2 className="mb-3 text-base font-medium">{artifact.title}</h2>
          ) : null}
          <EChart option={artifact.option} height="60vh" />
        </div>
      );
    }
    case "mermaid":
      if (!artifact.source) return <Placeholder label="Preparing diagram…" />;
      return (
        <div>
          {artifact.title ? (
            <h2 className="mb-3 text-base font-medium">{artifact.title}</h2>
          ) : null}
          <MermaidDiagram source={artifact.source} />
        </div>
      );
    case "empty":
    default:
      return <WorkspaceEmpty />;
  }
}

function WorkspaceEmpty() {
  return (
    <div className="flex h-full items-center justify-center p-8">
      <div className="max-w-sm space-y-3 text-center">
        <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <ChartColumnIcon className="size-5" />
        </div>
        <div className="text-sm text-muted-foreground">
          Charts and diagrams the assistant produces appear here.
        </div>
      </div>
    </div>
  );
}

function Placeholder({ label }: { label: string }) {
  return (
    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
      {label}
    </div>
  );
}

export function Workspace({ artifact }: { artifact: ArtifactState }) {
  if (artifact.kind === "empty") return <WorkspaceEmpty />;
  return (
    <div className="h-full overflow-auto p-6">
      <ArtifactView artifact={artifact} />
    </div>
  );
}
```

- [ ] **Step 4: Typecheck** — `npm run typecheck -w web` (remaining errors only for files of later tasks).

### Task B4: Roles + follow-up chips

**Files:** Create: `web/src/lib/roles.ts`, `web/src/components/suggest-followups.tsx`

- [ ] **Step 1: Write `web/src/lib/roles.ts`**

```ts
export type Role = "process_owner" | "team_lead" | "director";

export const isRole = (value: string): value is Role =>
  value === "process_owner" || value === "team_lead" || value === "director";

export interface PromptSuggestion {
  title: string;
  label: string;
  prompt: string;
}

export const ROLE_OPTIONS: Array<{ id: Role; label: string }> = [
  { id: "team_lead", label: "Team lead" },
  { id: "process_owner", label: "Process owner" },
  { id: "director", label: "Director" },
];

export const ROLE_SUGGESTIONS: Record<Role, PromptSuggestion[]> = {
  team_lead: [
    {
      title: "Queue health",
      label: "open tickets by group, aging",
      prompt:
        "Show me queue health: open incidents by assignment group with aging buckets (0-1d, 1-7d, 7-30d, >30d).",
    },
    {
      title: "P1/P2 right now",
      label: "active critical incidents",
      prompt: "What P1 and P2 incidents are active right now, and who owns them?",
    },
    {
      title: "SLA at risk",
      label: "approaching breach",
      prompt: "Which open tickets have SLAs approaching breach (>75% elapsed)?",
    },
    {
      title: "Workload balance",
      label: "open tickets per assignee",
      prompt: "Chart open incident count per assignee on my teams — who's overloaded?",
    },
  ],
  process_owner: [
    {
      title: "Incident process health",
      label: "reopen rate, SLA, missing CIs",
      prompt:
        "Assess incident process health over the last 90 days: reopen rate, SLA attainment, and % of incidents without a CI.",
    },
    {
      title: "Emergency changes",
      label: "% emergency, success rate",
      prompt:
        "Show emergency change percentage and change success rate by month for the last 6 months.",
    },
    {
      title: "Recurring issues",
      label: "incidents per problem",
      prompt:
        "Which problems have the most linked incidents? Surface recurring-issue candidates.",
    },
    {
      title: "Stuck requests",
      label: "RITMs by stage and age",
      prompt: "Where are requested items getting stuck? Chart open RITMs by stage and age.",
    },
  ],
  director: [
    {
      title: "Lay of the land",
      label: "headline KPIs this month",
      prompt:
        "Give me the lay of the land: incident volume trend, MTTR, SLA attainment, and change success rate for the last 90 days.",
    },
    {
      title: "Volume trend",
      label: "incidents/day, last 30 days",
      prompt: "Show incident volume per day for the last 30 days as a line chart with a trend annotation.",
    },
    {
      title: "Where's the risk",
      label: "aging P1s, recurring problems",
      prompt:
        "Where is the operational risk concentrated? Aging high-priority incidents, recurring problems, and CIs with the most incidents.",
    },
    {
      title: "Scorecards",
      label: "PA indicators snapshot",
      prompt: "Show my Performance Analytics scorecards and flag anything off target.",
    },
  ],
};
```

- [ ] **Step 2: Write `web/src/components/suggest-followups.tsx`**

```tsx
import { makeAssistantToolUI, useAui, useAuiState } from "@assistant-ui/react";
import { Button } from "@/components/ui/button";

interface SuggestFollowupsArgs {
  items?: Array<{ label?: string; prompt?: string }>;
}

function SuggestionChips({ args }: { args: SuggestFollowupsArgs }) {
  const api = useAui();
  // Appending while a run is active corrupts the message tree — wait for idle.
  const isRunning = useAuiState((s) => s.thread.isRunning);
  const items = (args.items ?? []).filter(
    (item): item is { label: string; prompt: string } =>
      typeof item?.label === "string" && typeof item?.prompt === "string",
  );
  if (items.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2 py-1">
      {items.map((item) => (
        <Button
          key={item.label}
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full"
          disabled={isRunning}
          onClick={() => {
            if (isRunning) return;
            api.thread().append({
              role: "user",
              content: [{ type: "text", text: item.prompt }],
            });
          }}
        >
          {item.label}
        </Button>
      ))}
    </div>
  );
}

export const SuggestFollowupsToolUI = makeAssistantToolUI<
  SuggestFollowupsArgs,
  unknown
>({
  toolName: "suggest_followups",
  render: ({ args }) => <SuggestionChips args={args} />,
});
```

### Task B5: App shell + runtime wiring

**Files:** Create: `web/src/App.tsx`

- [ ] **Step 1: Write `web/src/App.tsx`**

```tsx
import { useEffect, useState } from "react";
import {
  AssistantRuntimeProvider,
  AuiProvider,
  Interactables,
  Suggestions,
  useAui,
} from "@assistant-ui/react";
import {
  AssistantChatTransport,
  useChatRuntime,
} from "@assistant-ui/react-ai-sdk";
import { PanelRightIcon } from "lucide-react";
import { Thread } from "@/components/assistant-ui/thread";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { Workspace, useWorkspaceInteractable } from "@/components/workspace";
import { SuggestFollowupsToolUI } from "@/components/suggest-followups";
import { ROLE_OPTIONS, ROLE_SUGGESTIONS, isRole, type Role } from "@/lib/roles";

const ROLE_STORAGE = "nowchat:role";
const VIEW_STORAGE = "nowchat:viewMode";

type ViewMode = "thread" | "sidebar";
const isViewMode = (v: string): v is ViewMode => v === "thread" || v === "sidebar";

function Chat({
  role,
  viewMode,
  onViewModeChange,
}: {
  role: Role;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}) {
  const runtime = useChatRuntime({
    transport: new AssistantChatTransport({
      api: "/api/chat",
      body: { role },
    }),
  });

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ChatBody role={role} viewMode={viewMode} onViewModeChange={onViewModeChange} />
    </AssistantRuntimeProvider>
  );
}

function ChatBody({
  role,
  viewMode,
  onViewModeChange,
}: {
  role: Role;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}) {
  const aui = useAui({
    suggestions: Suggestions(ROLE_SUGGESTIONS[role]),
    interactables: Interactables(),
  });

  return (
    <AuiProvider value={aui}>
      <SuggestFollowupsToolUI />
      <ChatLayout viewMode={viewMode} onViewModeChange={onViewModeChange} />
    </AuiProvider>
  );
}

function ChatLayout({
  viewMode,
  onViewModeChange,
}: {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}) {
  const sidebar = viewMode === "sidebar";
  const { artifact } = useWorkspaceInteractable(sidebar);

  // Auto-open the pane the first time an artifact lands.
  useEffect(() => {
    if (artifact.kind !== "empty" && !sidebar) onViewModeChange("sidebar");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifact]);

  return (
    <div
      className="min-h-0 flex-1 grid grid-rows-1 transition-[grid-template-columns] duration-200 ease-out"
      style={{ gridTemplateColumns: sidebar ? "1fr 520px" : "0fr 1fr" }}
    >
      <div className="min-w-0 min-h-0 overflow-hidden border-r">
        <Workspace artifact={artifact} />
      </div>
      <div className="min-w-0 min-h-0 overflow-hidden">
        <Thread />
      </div>
    </div>
  );
}

export default function App() {
  const [role, setRole] = useState<Role>("team_lead");
  const [viewMode, setViewMode] = useState<ViewMode>("thread");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const storedRole = window.localStorage.getItem(ROLE_STORAGE);
    if (storedRole && isRole(storedRole)) setRole(storedRole);
    const storedView = window.localStorage.getItem(VIEW_STORAGE);
    if (storedView && isViewMode(storedView)) setViewMode(storedView);
    setHydrated(true);
  }, []);

  const handleRoleChange = (next: Role) => {
    window.localStorage.setItem(ROLE_STORAGE, next);
    setRole(next);
  };
  const handleViewModeChange = (next: ViewMode) => {
    window.localStorage.setItem(VIEW_STORAGE, next);
    setViewMode(next);
  };

  if (!hydrated) return null;
  return (
    <TooltipProvider>
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between border-b px-4 py-2 text-sm">
          <span className="font-medium">nowchat · IT Ops Analytics</span>
          <div className="flex items-center gap-4">
            <Button
              type="button"
              variant={viewMode === "sidebar" ? "secondary" : "ghost"}
              size="icon-sm"
              onClick={() =>
                handleViewModeChange(viewMode === "sidebar" ? "thread" : "sidebar")
              }
              aria-label="Toggle workspace pane"
              aria-pressed={viewMode === "sidebar"}
            >
              <PanelRightIcon />
            </Button>
            <div className="flex items-center gap-2">
              <label htmlFor="role-picker" className="text-muted-foreground">
                Role
              </label>
              <select
                id="role-picker"
                value={role}
                onChange={(e) => {
                  if (isRole(e.target.value)) handleRoleChange(e.target.value);
                }}
                className="rounded-md border bg-background px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>
        {/* key={role} resets the thread on role switch — intentional */}
        <Chat
          key={role}
          role={role}
          viewMode={viewMode}
          onViewModeChange={handleViewModeChange}
        />
      </div>
    </TooltipProvider>
  );
}
```

Note: if the recovered `thread.tsx`'s welcome view doesn't consume `Suggestions` from aui automatically, wire `ROLE_SUGGESTIONS[role]` into its welcome-suggestions component the same way the legacy `App.tsx` did (reference: `git show 6c665a6:src/App.tsx`).

- [ ] **Step 2: Full web typecheck + build**

Run: `npm run typecheck -w web` then `npm run build -w web`
Expected: clean; `web/dist/` produced. Fix residual import/type errors in recovered components (commonly: removed catalog imports, unused vars under `noUnusedLocals`).

**Track B done-signal to orchestrator:** report files created/adapted and typecheck/build output.

---

## Stage 2 (sequential, orchestrator)

### Task C1: Review + commit each track

- [ ] **Step 1:** Review Track A diff (`git diff -- server`), then Track B diff (`git diff -- web`). Check: no secrets, no stray git/npm operations, conventions match plan.
- [ ] **Step 2:** `npm run typecheck` (both workspaces) and `npm run build` from root — expected clean.
- [ ] **Step 3:** Commit per track:

```bash
git add server && git commit -m "Add v2 server: Hono + Bedrock agent with ServiceNow analytics tools"
git add web && git commit -m "Add v2 web app: assistant-ui chat with ECharts workspace pane"
```

### Task C2: Live integration verify

- [ ] **Step 1:** Create `.env` from `.env.example`. SN sandbox creds: reuse values from the legacy `.env` if present (`VITE_SN_INSTANCE` → `SN_INSTANCE`, etc.); otherwise ask Abey. Bedrock: ask Abey for the auth path (API key vs AWS profile) if neither is configured.
- [ ] **Step 2:** `npm run dev` — both processes start; no boot errors.
- [ ] **Step 3:** `curl -s localhost:3001/api/health` → `{"ok":true,...}` (or a clear SN error if creds are wrong — fix and retry).
- [ ] **Step 4:** Browser e2e at `localhost:5173` (use Playwright MCP): send "Show incident volume by day for the last 30 days as a line chart" → expect sn_aggregate (or PA) tool calls and a line chart in the workspace pane. Then "top 10 assignment groups by open incidents" → horizontal bar. Verify follow-up chips render and click-through works after the run settles.
- [ ] **Step 5:** Fix anything broken; commit fixes (`git add -A && git commit -m "Fix integration issues from live verify"`).

### Task C3: Docs rewrite

- [ ] **Step 1:** Rewrite `README.md`: what it is (one paragraph), architecture diagram (browser → backend → Bedrock/ServiceNow), quickstart (`cp .env.example .env`, fill, `npm install`, `npm run dev`), production (`npm run build && npm start`), env var table, KPI/agent capabilities overview. Remove all catalog/persona content; keep MIT license note.
- [ ] **Step 2:** Rewrite `CLAUDE.md` for v2: stack, workspace layout, architectural anchor (backend routes SN + AI; secrets in env; static frontend served by server), agent composition (prompt blocks + tool registry in `server/src/agent/`), commands (`npm run dev`, `npm run typecheck`, `npm run build`), gotchas (NodeNext `.js` imports in server; assistant-ui scaffold ownership; sandbox creds from Abey; role selector resets thread by design).
- [ ] **Step 3:** Commit: `git add README.md CLAUDE.md && git commit -m "Rewrite README and CLAUDE.md for v2"`

### Task C4: Final review

- [ ] **Step 1:** Run the superpowers:requesting-code-review flow against the full v2 diff range (`git diff 6c665a6..HEAD`); fix high-confidence findings; commit.

---

## Self-review notes (done at plan time)

- Spec coverage: backend (§4 backend → A1–A5), frontend (§4 frontend → B1–B5), agent design (§4 agent → A3/A4), error handling (§5 → `safe()` wrapper + health endpoint + boot validation), testing (§6 → typecheck/build/live verify in C1–C2), greenfield layout (§4 layout → Task 1).
- Type consistency: `Role` defined identically in `server/src/agent/prompt.ts` and `web/src/lib/roles.ts` (duplicated across packages deliberately — no shared package for one type union). `WorkspaceState`/artifact schema names match between B3 and the prompt's WORKSPACE_BLOCK artifact kinds (`chart`, `mermaid`, `empty`).
- Known risk points called out inline: `frontendTools` type boundary (A5), thread.tsx suggestions wiring (B5), super_class display-value resolution in `getSchema` (A2) — verify against the live instance in C2 and simplify to a single-table lookup if the label round-trip proves brittle.
