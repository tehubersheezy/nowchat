# nowchat v2 — IT Operations Analytics Workspace

**Date:** 2026-06-09
**Status:** Approved direction from Abey (via /goal + follow-up messages); design decisions below marked as directed vs. assumed.

## 1. What we're building

A chatbot workspace where an IT operations leader (process owner, team lead,
or director) gets a lay of the land by conversing with an agent that analyzes
live ServiceNow data. The agent:

- queries ServiceNow via the **Table API**, **Aggregate API** (GlideAggregate
  / `/api/now/stats`), and **Performance Analytics Scores/Scorecards APIs**
- renders **Apache ECharts** visualizations on the fly into a workspace pane
  beside the chat
- understands the **ITSM data model** — incidents, problems, changes,
  requested items, affected CIs — and can cut the data many ways
- proactively guides users toward **best-practice KPIs** for their role

This replaces the previous multi-persona app (end-user catalog ordering, ITIL
ticket fulfillment, leadership analytics). v2 is the leadership/analytics
surface only, done properly.

## 2. Inputs and decisions

Directed by Abey:

| Decision | Source |
|---|---|
| Rebuild around IT-ops analytics only; drop the rest | /goal |
| Model: Claude Opus 4.8 | /goal |
| Provider: Amazon Bedrock | /goal |
| Self-hosted deployment | follow-up message |
| A backend routes both ServiceNow calls and AI calls | follow-up message |
| Frontend stays on assistant-ui | follow-up message |
| Greenfield — build fresh, don't carve down the old app | follow-up message |

Assumed (flag if wrong):

1. **Greenfield within this repo.** The legacy app is checkpointed in git
   history and then removed; the new app is written from scratch as two
   workspaces (`web/`, `server/`). A separate repo would lose the history and
   the goal said "in this project".
2. **Secrets move server-side.** SN credentials and AWS credentials are
   backend env config (`.env`), not browser localStorage. The API-key gate and
   SN settings dialog go away.
3. **Single agent, role-aware.** One ops-analytics agent; a lightweight role
   selector (process owner / team lead / director) tunes the prompt guidance
   and starter suggestions. No more per-persona tool groups.
4. **Read-only.** No ticket-write tools (work notes, state changes,
   assignment) in v2 — an analytics surface shouldn't mutate records.
5. **No auth on the backend itself** in v2 (self-hosted behind whatever the
   operator puts in front of it). Noted as future work.

## 3. Approaches considered

- **A. In-place rebuild.** Carve the analytics surface out of the existing
  app. Initially recommended; **overridden by Abey: greenfield**.
- **B. Greenfield in this repo (chosen, directed).** Remove the legacy app
  (it stays in git history), scaffold fresh `web/` + `server/` workspaces,
  and write the new app from scratch with current canonical assistant-ui
  scaffolding (`npx assistant-ui add`). Old code remains consultable via
  history; nothing is carried over wholesale.
- **C. Keep browser-direct AI + thin proxy.** Contradicts the directed
  backend architecture and keeps secrets in the browser. Rejected.

## 4. Architecture

```
Browser (Vite + React 19 + assistant-ui)          Node backend (Hono)
┌──────────────────────────────────┐   POST /api/chat   ┌──────────────────────────┐
│ Thread (chat)  │ Workspace pane  │ ─────────────────▶ │ streamText (AI SDK v6)    │
│                │ (ECharts)       │ ◀───────────────── │  ├─ model: Bedrock        │
│ client tools:  │                 │  UI message stream │  │   us.anthropic.        │
│  update_workspace (interactable) │                    │  │   claude-opus-4-8      │
│  suggest_followups               │                    │  ├─ server tools:        │
└──────────────────────────────────┘                    │  │   sn_query_table      │
                                                        │  │   sn_aggregate        │
                                                        │  │   sn_get_scorecards   │
                                                        │  │   sn_search_indicators│
                                                        │  │   sn_get_indicator_   │
                                                        │  │   trend, sn_schema    │
                                                        │  └─ client tools fwd'd  │
                                                        │     (no execute)        │
                                                        │ ServiceNow REST ◀── env │
                                                        │ creds (basic auth)      │
                                                        │ serves built frontend   │
                                                        └──────────────────────────┘
```

### Backend (`server/`)

- **Runtime:** Node 20+, **Hono** + `@hono/node-server`. One process: serves
  the built frontend (static) and the API. Dev mode: Vite dev server proxies
  `/api` to it (replaces the current X-Snow-Instance dev-proxy plugin).
- **`POST /api/chat`:** AI SDK route. `streamText({ model, system, messages,
  tools, stopWhen: stepCountIs(12) })` → `toUIMessageStreamResponse()`.
- **Model:** `@ai-sdk/amazon-bedrock` provider. Default model
  `us.anthropic.claude-opus-4-8` (geo US inference profile); region and
  model overridable via env (`BEDROCK_REGION`, `BEDROCK_MODEL`, optionally
  `global.anthropic.claude-opus-4-8`). Auth via standard AWS credential
  chain or `AWS_BEARER_TOKEN_BEDROCK` (Bedrock API key) — operator's choice.
- **Server tools** (execute on backend, call ServiceNow with env creds):
  - `sn_query_table` — Table API; record-level slices, breakdown discovery
    (`pa_breakdowns`), reference lookups
  - `sn_aggregate` — `/api/now/stats` (GlideAggregate): COUNT/SUM/AVG/MIN/MAX
    with group-by, having, order-by — the workhorse for cutting data
  - `sn_get_scorecards` — PA scorecards (current indicator values)
  - `sn_search_indicators` — find PA indicator UUIDs by name/description
  - `sn_get_indicator_trend` — PA Scores time series, with breakdown support
  - `sn_schema` — `sys_dictionary`/`sys_db_object` lookup so the agent can
    discover fields/choices before slicing unfamiliar tables
- **Client tools** (declared by frontend, forwarded in the request body and
  registered server-side without `execute` via assistant-ui's frontend-tools
  mechanism): `update_workspace` (interactable), `suggest_followups`.
- **SN client:** current `snow-client.ts` helpers ported to the server
  (queryTable, aggregate, scorecards, indicators, trend); catalog/order/write
  helpers deleted. Credentials from `SN_INSTANCE` / `SN_USERNAME` /
  `SN_PASSWORD` env vars.
- **Env validation at boot:** fail fast with a clear message listing missing
  vars.

### Frontend (`src/`)

- Keep: assistant-ui thread components, workspace pane + interactable
  (`update_workspace` live-streaming artifact), EChart + Mermaid renderers,
  follow-up suggestion chips (with the run-guard fix), context display,
  export transcript.
- Transport: replace `BrowserAnthropicChatTransport` with the standard AI SDK
  `DefaultChatTransport` pointing at `/api/chat` (assistant-ui
  `useChatRuntime`). Role and any client-tool schemas ride in the request
  body.
- Remove: API-key gate, model picker (server decides), SN settings dialog,
  persona picker, catalog artifacts (`catalog_form`, `catalog_items`) and the
  entire `src/catalog/` tree (~1.7k LOC + tests).
- Add: **role selector** (process owner / team lead / director) in the
  header; switching roles resets the thread (same `key={role}` pattern as
  today) and swaps starter suggestions.
- Workspace artifacts in v2: `chart` (ECharts option), `mermaid` (kept — CI
  relationship/flow diagrams are genuinely useful for ops), `empty`.

### Agent design (`server/agent.ts`)

System prompt assembled from blocks:

1. **Mission block** — you are an IT operations analytics copilot; lead with
   data, charts over tables, aggregate before fetching records.
2. **ITSM data model block** — tables and how they join: `incident`,
   `problem`, `change_request`, `sc_req_item`/`sc_request`, `task` (parent),
   `task_ci` → `cmdb_ci` (affected CIs), `cmdb_ci_service`,
   `task_sla`/`contract_sla` (SLA attainment), `sys_user_group`
   (assignment_group), key fields, state models, and encoded-query idioms
   (`sys_created_onONLast 30 days@...`, `GROUPBY`, dotwalking).
3. **KPI library block** — best-practice KPIs per process with definitions
   and how to compute each from the APIs:
   - *Incident:* volume trend, MTTR, backlog age, SLA attainment, % reopened,
     first-call resolution, P1 count, aging buckets, top assignment groups/CIs
   - *Problem:* open problems by age, incidents linked per problem, known
     error count, time-to-root-cause
   - *Change:* change success rate, emergency change %, failed/rolled-back
     changes, lead time, changes per CI vs incident correlation
   - *Request:* fulfillment time, volume by item, aging RITMs
   - Guidance on PA-first (use indicators when they exist; fall back to
     `sn_aggregate` when they don't).
4. **Role guidance block** (varies by selector) — directors get
   trends/targets/cross-process rollups; team leads get queue health,
   workload balance, aging; process owners get process-compliance KPIs
   (reopen rate, emergency change %, SLA breaches) and improvement levers.
5. **Workspace/charting block** — carried over from today: tool-call-first,
   chart-type rules (horizontal bars for rankings, lines for trends, Pareto
   for skew, no pies >5 slices), direction-aware target coloring, ask +
   `suggest_followups` when scope is ambiguous.

Thinking: start without a thinking config (Opus 4.8 default); optionally
enable adaptive thinking later via the provider's
`additionalModelRequestFields` once baseline behavior is validated.

### Repo layout (greenfield)

The legacy app (root `src/`, `vite.config.ts`, root tsconfigs, `index.html`,
`skills/`) is deleted in one commit after the checkpoint; `docs/`, `CLAUDE.md`
(rewritten), and `README.md` (rewritten) remain. New layout:

```
package.json          # npm workspaces root: web, server; dev/build/typecheck scripts
web/                  # Vite + React 19 + TS + Tailwind v4 + assistant-ui
server/               # Hono + AI SDK v6 + @ai-sdk/amazon-bedrock@4 + SN client
.env.example          # SN_INSTANCE, SN_USERNAME, SN_PASSWORD, BEDROCK_REGION, BEDROCK_MODEL, AWS auth
```

Key integration facts (verified):

- `@assistant-ui/react-ai-sdk` v6 line: client `useChatRuntime({ transport:
  new AssistantChatTransport({ api: "/api/chat" }) })` forwards system +
  frontend tools automatically; server consumes them via `frontendTools(tools)`
  spread alongside server tools; multi-step via `stopWhen: stepCountIs(N)`;
  respond with `result.toUIMessageStreamResponse()`.
- `@ai-sdk/amazon-bedrock@^4` is the ai@6-compatible provider line; auth via
  `apiKey` (Bedrock API key / `AWS_BEARER_TOKEN_BEDROCK`) or
  `credentialProvider: fromNodeProviderChain()`.
- Bedrock model IDs: `us.anthropic.claude-opus-4-8` (geo) /
  `global.anthropic.claude-opus-4-8` (global) — no `-v1:0` suffix.

## 5. Error handling

- Backend tool errors (SN 4xx/5xx, timeouts) return structured error strings
  to the model so it can adapt or tell the user; never crash the stream.
- Boot-time env validation; `/api/health` reports SN reachability (cheap
  `sys_properties` ping) for self-hosted ops.
- Frontend stream errors surface in-thread via assistant-ui's error UI.

## 6. Testing & verification

- `npx tsc -b --force` across both packages (workspaces or two tsconfigs).
- `npm run build` produces frontend bundle; `npm run dev` runs backend +
  Vite together.
- Manual end-to-end against the sandbox SN instance (creds from Abey's
  `.env`, never committed): incident volume trend chart, aggregate by
  assignment group, PA indicator trend with breakdown, schema discovery on an
  unfamiliar table.
- vitest is not installed today; v2 keeps it that way (no new test
  infrastructure in this pass) — verification is typecheck + build + live
  probe.

## 7. Out of scope (v2)

- Backend authentication/multi-user tenancy (operator fronts it themselves)
- Thread persistence (assistant-cloud or DB)
- Write operations on tickets
- Catalog anything
- Multi-agent delegation (the agent-config block structure keeps the door
  open)
