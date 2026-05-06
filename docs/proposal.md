# nowchat on ServiceNow — Initial Project Proposal

**Status:** Draft — for review
**Author:** Abey Ahmad
**Last updated:** 2026-05-04

---

## 1. Summary

nowchat is a browser-only AI chat experience for ServiceNow. This proposal
adapts the existing prototype to a production deployment where:

- **ServiceNow serves the page** (static bundle, no separate web server).
- **The LLM is the company's internal CORS-enabled Bedrock endpoint** (no
  Anthropic, no third-party LLM traffic, no API keys in the browser).
- **Three persona-scoped agents** ship in v1: a self-service agent for end
  users, an ITIL agent for fulfillers, and a management agent for analytics.

The prototype already encodes this three-persona shape in
`src/lib/agent-config.ts` — this proposal is mostly about the deployment
model and the LLM-provider swap, not net-new feature work.

## 2. Problem & opportunity

ServiceNow's native chat experiences (Now Assist, Virtual Agent) are powerful
but constrained: scripted topic flows, vendor lock-in to ServiceNow's LLM
choices, and limited ability to render rich inline UI (charts, forms,
diagrams) in the chat itself.

What we want instead:

- A chat surface that **renders ServiceNow UI inline** — order forms,
  catalog cards, charts, diagrams — driven by tool calls, not topic blocks.
- A **single conversational interface** that adapts to who's using it: a
  requester, a fulfiller, or a manager.
- **No new infrastructure** to operate. The page lives in ServiceNow and
  talks directly to two CORS-friendly endpoints (Bedrock and the SN APIs
  it's already same-origin to).
- **No secrets in the browser.** End users authenticate as themselves to
  ServiceNow; Bedrock is reached over a corporate-network-only endpoint.

## 3. Solution overview

A statically-hosted React/TypeScript SPA bundled into ServiceNow as a UI
Page (or Portal widget — see §4.1), exposing three role-aware agents:

| Agent | Persona key | Primary user | Core jobs |
|---|---|---|---|
| **Self-Service** | `end_user` | All employees | Order from the catalog; check status of own requests |
| **ITIL** | `itil` | Fulfillers, agents | Navigate work queues; update, reassign, resolve tickets |
| **Management** | `leadership` | Managers, execs | Trend analysis, scorecards, breakdowns, KPI charts |

All three share the same shell, runtime, and rendering primitives. They
differ in:

1. **Tool set exposed to the model** (least-privilege per persona).
2. **System prompt** (mode-specific guidance + behavior rules).
3. **Suggested prompts** (the empty-state quick-start cards).

This separation already exists — see `PERSONA_GROUPS` and
`PERSONA_PROMPT_BLOCKS` in `src/lib/agent-config.ts:35` and `:451`.

## 4. Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│  ServiceNow instance (e.g. acme.service-now.com)                │
│                                                                 │
│  ┌─────────────────┐     same-origin     ┌──────────────────┐   │
│  │ UI Page / Portal│ ─────────────────►  │  /api/now/*      │   │
│  │  (nowchat SPA)  │   session cookie    │  Table, Catalog, │   │
│  │                 │                     │  Aggregate, PA   │   │
│  └────────┬────────┘                     └──────────────────┘   │
└───────────┼─────────────────────────────────────────────────────┘
            │
            │  cross-origin, CORS-enabled
            │  bearer auth (corp SSO token)
            ▼
       ┌────────────┐
       │  Internal  │
       │  Bedrock   │
       │  Gateway   │
       └────────────┘
```

### 4.1 Hosting on ServiceNow

Two viable shapes; we'll pick during phase 1:

- **UI Page + JS Includes.** Build the Vite bundle, attach JS/CSS as Script
  Includes / UI Scripts referenced from a UI Page. Simplest, oldest, works
  on any instance.
- **Service Portal widget.** Wrap the bundle in a widget; benefits from
  Portal theming and routing. Slight indirection, friendlier to embed
  alongside other portal content.

We will *not* use Now Experience UI Builder for v1 — the build/deploy story
is heavier and the value (component framework integration) doesn't help us
since we render our own everything.

The Vite build emits hashed assets. We'll either:
- Upload bundle artifacts as attachments to a `sys_attachment` record
  referenced by the UI Page, or
- Inline the (minified) bundle into a UI Script. Less elegant; only
  considered if attachment-based loading hits SN's content-type/CSP quirks.

### 4.2 LLM access (internal Bedrock)

The current prototype uses `@ai-sdk/anthropic` with the
`anthropic-dangerous-direct-browser-access: true` header
(`src/lib/anthropic-transport.ts:47`). For production:

- **Swap to `@ai-sdk/amazon-bedrock`** if the internal gateway speaks the
  Bedrock InvokeModel API natively.
- **Or use a custom fetch-based AI SDK transport** that targets the gateway
  and translates the AI SDK message protocol. This is the same shape as
  the existing `BrowserAnthropicChatTransport`.

The Bedrock endpoint being **CORS-enabled** is the load-bearing assumption.
Without it, we'd need a proxy — but the assumption is given.

Auth to Bedrock: **bearer token from corporate SSO**, fetched once on app
load (likely via an existing internal SDK or a `/whoami`-style endpoint
already trusted on the corp network). No API keys in localStorage in
production.

### 4.3 ServiceNow API access

This is the cleanest part. Because the page is **served from the SN
instance itself**, every call to `/api/now/...` is same-origin and rides
the user's existing SN session cookie.

That means we **delete most of `vite.config.ts`'s SN proxy plugin** and the
`X-Snow-Instance` machinery — those exist only because the dev environment
is cross-origin. In production:

```ts
// Today (dev / standalone build):
fetch("/api/sn/api/now/table/incident", {
  headers: { "X-Snow-Instance": "https://...", authorization: "Basic ..." }
})

// In production on SN:
fetch("/api/now/table/incident", { credentials: "include" })
```

`src/lib/snow-client.ts` is the only file that needs to know the
difference. It can branch on `import.meta.env.MODE` or, better, on a build
flag `VITE_DEPLOY_TARGET=servicenow`.

### 4.4 Persona resolution

The prototype has a manual persona dropdown (`src/App.tsx`). In production,
**the persona is derived from the user's SN roles**:

| Role(s) | Persona |
|---|---|
| `admin`, `it_pm`, or org-level approver roles | `leadership` |
| `itil` (or `itil_admin`, `sn_incident_write`, etc.) | `itil` |
| Anyone else | `end_user` |

Resolved once on page load by calling `/api/now/ui/user/current_user`. We
keep the dropdown available in non-prod modes for testing, gated by a
build flag.

This makes the persona switcher a *fallback*, not the primary mechanism —
which matches how SN already gates access elsewhere.

### 4.5 Thread persistence

Today threads live in localStorage. For v1 on SN, two options:

- **Keep localStorage.** Per-browser, per-user. Lowest effort. Acceptable if
  threads are considered ephemeral working notes.
- **Custom SN table** (`x_nowchat_thread`, `x_nowchat_message`). Threads
  follow the user across browsers; queryable for support; honors data-
  retention policy. Heavier — needs an Update Set, ACLs, etc.

Recommendation: ship v1 on localStorage; promote to SN-table persistence in
a follow-up once usage patterns are observed.

## 5. The three agents

### 5.1 Self-Service Agent (`end_user`)

**Who:** Any employee filing a request or checking on one.

**Tools exposed:**
- `core`: `render_chart`, `render_mermaid` (rare for this persona, but
  available — e.g., visualizing one's own request volume).
- `catalog_browse`: `sn_get_catalog_items`, `sn_get_catalog_item`,
  `render_catalog_items`.
- `catalog_submit`: `render_catalog_form` (orders submitted via the form's
  internal `order_now` call).
- `tickets_read`: `sn_query_table` — scoped by prompt to
  `opened_by=javascript:gs.getUserID()` for "my requests" lookups.

**Behavior rules (already in `END_USER_BLOCK`):** when offering catalog
options, render cards (`render_catalog_items`), not prose. When the user
picks one, render the form (`render_catalog_form`). Don't ask follow-up
questions before showing the form — let them fill it in.

**Sample interactions:**
- "I need a new laptop." → renders top relevant catalog items as cards →
  user clicks Order Now → form renders inline → submit.
- "What's the status of my recent requests?" → queries `sc_request` filtered
  by current user → renders a compact table with state and request numbers.
- "How do I get a parking pass?" → catalog search → render cards → if one
  obvious match, render the form directly with explanation above it.

**Success metric:** measured by self-service completion rate — % of
sessions that end in a submitted catalog request without contacting a
fulfiller out-of-band.

### 5.2 ITIL Agent (`itil`)

**Who:** Service desk agents, queue owners, fulfillers.

**Tools exposed:** Self-Service's full set, **plus**:
- `tickets_write`: `sn_update_record`, `sn_add_work_note`,
  `sn_change_state`, `sn_assign`.
- `analytics`: `sn_aggregate`, scorecards/indicators (useful for "how is
  my group doing this week").

**Behavior rules (`ITIL_BLOCK`):** default queries to the user's queue when
scope is unclear. Prefer the *semantic* write tools (`sn_add_work_note`,
`sn_change_state`, `sn_assign`) over the generic `sn_update_record` —
they're safer and the model is much less likely to set the wrong field.
Confirm before changing state if the table's state semantics are
ambiguous.

**Sample interactions:**
- "What's in my queue right now?" → `sn_query_table` with
  `assigned_to=javascript:gs.getUserID()^active=true^ORDERBYpriority` →
  rendered inline.
- "Resolve INC0010001 and add a work note: 'Confirmed fix with user.'" →
  `sn_change_state` (state=6) + `sn_add_work_note`. Acts atomically;
  reports both back.
- "Reassign INC0010001 to Network Operations." → looks up the group
  sys_id, calls `sn_assign`.
- "Show me how my group is trending on MTTR." → bridges into analytics.

**Success metric:** time-to-action for common ticket operations vs
in-platform UI baseline (resolve, reassign, comment).

### 5.3 Management Agent (`leadership`)

**Who:** Group managers, directors, ops leads.

**Tools exposed:**
- `core`: `render_chart`, `render_mermaid`.
- `tickets_read`: `sn_query_table` (read-only).
- `analytics`: `sn_aggregate`, `sn_get_scorecards`, `sn_search_indicators`,
  `sn_get_indicator_trend`.

**No write tools.** A leadership chat that can accidentally reassign
incidents is a footgun.

**Behavior rules (`LEADERSHIP_BLOCK`):** lead with charts, not rows.
Performance Analytics is the primary lens — the standard workflow is
*search indicator → fetch trend → render line chart with target line*.
Color encoding respects indicator direction (Minimize vs Maximize) so
charts read at a glance.

**Sample interactions:**
- "Incident volume by day, last 30 days." → indicator search → trend →
  `render_chart` line with `markLine` on target.
- "Top 10 assignment groups by open incident count." → `sn_aggregate` on
  `incident` grouped by `assignment_group` → horizontal bar chart.
- "Where's MTTR trending across priority bands?" → indicator search → trend
  with `breakdownSysId` for Priority → multi-series line chart.
- "Show me my Performance Analytics scorecards." → `sn_get_scorecards`
  filtered to favorites/key indicators → KPI cards or gauge grid.

**Success metric:** dashboard-creation displacement — does conversational
exploration replace some of the bespoke PA dashboard work?

## 6. What's already built vs net-new

| Capability | Status |
|---|---|
| Three-persona tool/prompt scoping | **Built** (`agent-config.ts`) |
| Inline catalog form with full variable rendering | **Built** (`src/catalog/`, 1.7k LOC) |
| Inline ECharts + Mermaid rendering | **Built** |
| ServiceNow Table / Aggregate / Catalog / PA clients | **Built** (`snow-client.ts`) |
| AI SDK v6 streaming with multi-step tool loops | **Built** |
| Direct-browser LLM transport (with Anthropic) | **Built** — needs swap |
| **Bedrock transport** | **New** — small (mirror existing transport) |
| **SN-hosted bundle (UI Page or Portal widget)** | **New** — Update Set + build pipeline |
| **Same-origin SN client mode** | **Small change** — branch in `snow-client.ts` |
| **Role-based persona resolution** | **New** — small (`/api/now/ui/user/current_user`) |
| **SSO bearer token fetch for Bedrock** | **New** — depends on corp infra |
| Optional: SN-table thread persistence | **Future** |

The honest read: **maybe 30% of v1 is new code; the rest is deployment +
swapping out two integration points.** That's the value of the prototype
shape — it was built with this end-state in mind.

## 7. Phases

**Phase 0 — Internal alignment (this doc).** Confirm Bedrock endpoint
shape (Bedrock-native vs OpenAI-shim), confirm SSO token model, confirm
hosting target (UI Page vs Portal widget), confirm persona-role mapping
with a real role-grant taxonomy from the SN admin team.

**Phase 1 — Bedrock transport + SN-mode build.** Swap LLM provider, add
`VITE_DEPLOY_TARGET=servicenow` build mode, branch `snow-client.ts` for
same-origin, add role-based persona resolution. Validate end-to-end
locally pointing at a sandbox SN instance.

**Phase 2 — SN deployment pipeline.** Update Set with the UI Page (or
Portal widget) + attached bundle assets. CI step: `npm run build` → upload
artifacts. First deployment to a sub-prod SN instance.

**Phase 3 — Pilot.** Enable for a small fulfiller group + one management
sponsor. Capture telemetry (tool-call counts, error rates, session length,
self-reported usefulness). Iterate on prompts and tool descriptions —
*these are the highest-leverage edits during pilot, not new features.*

**Phase 4 — Wider rollout + thread persistence.** Move threads to a custom
SN table. Open to all employees behind a feature toggle. Add SN-side
audit logging for write tools.

## 8. Risks & open questions

- **Bedrock model selection.** The prototype defaults to Sonnet 4.6
  (`DEFAULT_MODEL` in `src/lib/anthropic-transport.ts:20`). What models are
  exposed via the internal gateway, and does the AI SDK provider support
  tool-use with them at parity? *Tool-use behavior varies enough across
  models that this needs to be tested empirically, not assumed.*
- **Streaming vs non-streaming gateway.** AI SDK assumes streaming. If the
  internal Bedrock gateway only supports non-streaming completions for
  tool-use, the UX degrades to "wait, then dump" — workable, not great.
- **CSP under ServiceNow.** Some SN instances enforce strict CSP on UI
  Pages. We may need an `eval`-free build (no dynamic imports), and
  Mermaid in particular sometimes wants `unsafe-eval`. Worth pre-flighting.
- **Bundle size on UI Page load.** The current dev bundle is large
  (catalog form + ECharts + Mermaid + Anthropic SDK). For SN-hosted, we
  should code-split the catalog form and lazy-load Mermaid/ECharts. Not a
  blocker — a polish item.
- **Audit & data governance.** Every tool call against `/api/now/*` is
  already audited by ServiceNow itself (since it goes through the user's
  session). LLM prompts and responses are *not* audited unless we wire
  that up. For leadership-tier use, this is probably fine; for some
  regulated tenants, it isn't.
- **Bedrock cost attribution.** Per-user / per-persona / per-team billing
  visibility — a shared internal endpoint usually handles this, but worth
  confirming before scaling.
- **Role-to-persona mapping is opinionated.** "What counts as leadership"
  is a real conversation, not a config value. Phase 0 captures this.

## 9. Glossary / appendix

- **Persona** — A label that scopes the LLM's tool set, prompt, and
  starter suggestions. Currently `end_user | itil | leadership | all`.
  Defined in `src/lib/agent-config.ts:17`.
- **Tool group** — A bundle of tools assigned to one or more personas.
  Today: `core`, `catalog_browse`, `catalog_submit`, `tickets_read`,
  `tickets_write`, `analytics`. Defined in `src/lib/agent-config.ts:27`.
- **render_*** **tool** — A tool whose `execute` is a no-op; the side
  effect is rendering UI inline in the chat via a matching
  `makeAssistantToolUI` component. Examples: `render_chart`,
  `render_mermaid`, `render_catalog_form`, `render_catalog_items`.
- **sn_*** **tool** — A tool that performs a real ServiceNow API call.
  Implementation in `src/lib/snow-client.ts`.
- **Performance Analytics (PA)** — ServiceNow's KPI/indicator framework.
  Provides time-series, breakdowns, and targets. Surfaced via
  `sn_search_indicators`, `sn_get_indicator_trend`, `sn_get_scorecards`.
