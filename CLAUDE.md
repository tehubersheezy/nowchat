# nowchat (v2)

Chat workspace for IT-ops leaders analyzing ServiceNow data. A Node backend
routes both AI calls (Claude Opus 4.8 on Amazon Bedrock) and ServiceNow REST
calls; the assistant-ui frontend renders ECharts into a live workspace pane.

## Layout (npm workspaces)
- `web/` — Vite 7 + React 19 + Tailwind v4 (tokens in `web/src/index.css` via
  `@theme`; no tailwind config file) + assistant-ui 0.12.x
- `server/` — Hono + AI SDK v6 + `@ai-sdk/amazon-bedrock` + ServiceNow client
- Spec/plan history in `docs/superpowers/`; legacy v1 app lives at git commit
  `6c665a6` (browser-direct Anthropic, catalog ordering, personas)

## Architectural anchor
**The backend routes everything; secrets are server env only.** Browser →
`POST /api/chat` (assistant-ui `AssistantChatTransport`, forwards frontend
tools + system) → `streamText` agent loop → ServiceNow tools execute
server-side. In production the server serves `web/dist`. Don't reintroduce
browser-held credentials.

## Agent composition (server/src/agent/)
- `prompt.ts` — system prompt blocks: mission, ITSM data model, KPI library,
  role guidance (`process_owner` / `team_lead` / `director`), workspace +
  chart rules. Role arrives in the request body from the web app.
- `tools.ts` — `buildServerTools(snow)`: sn_query_table, sn_aggregate,
  sn_get_scorecards, sn_search_indicators, sn_get_indicator_trend, sn_schema,
  suggest_followups. All read-only; SN failures return `{error}` strings so
  the model can adapt.
- `web/src/components/workspace.tsx` — `update_workspace` interactable
  (artifact kinds: `chart`, `mermaid`, `empty`); forwarded to the server
  automatically and wrapped with `frontendTools` in `server/src/index.ts`.

## Conventions & gotchas
- Env vars are `NOWCHAT_*`-prefixed deliberately — Node's `--env-file` lets
  inherited shell vars win, and this machine exports global `SN_USERNAME`/
  `SN_PASSWORD` for other tooling. Don't rename them back.
- `server/` uses NodeNext modules: relative imports need `.js` extensions.
- Root `package.json` pins `@assistant-ui/store@0.2.13` via `overrides`
  (0.2.14 peer-requires tap@0.6 which conflicts with @assistant-ui/react@0.12.28).
- Role switch remounts `<Chat key={role}>` and resets the thread —
  intentional.
- assistant-ui scaffold components under `web/src/components/assistant-ui/`
  and `ui/` are owned and edited in place (shadcn-style).
- New render-tools must be added to the `groupBy` exemption list in
  `web/src/components/assistant-ui/thread.tsx`.

## Commands
- `npm run dev` — server (tsx watch, `:3001` or `NOWCHAT_PORT`) + web (Vite
  `:5173`, proxies `/api` using the root `.env`)
- `npm run typecheck` / `npm run build` — both workspaces
- Restart dev (not HMR) after changing `vite.config.ts` or `.env`.

## Verification
- No test framework (intentional). Verify: typecheck + build + live probe.
- Sandbox SN instance creds belong in `.env` (gitignored) — ask Abey; never
  commit them.
- The local AWS account has Sonnet 4.6 / Haiku 4.5 Bedrock access but NOT
  Opus-tier (as of 2026-06-09); set
  `NOWCHAT_BEDROCK_MODEL=us.anthropic.claude-sonnet-4-6` for local runs until
  Opus 4.8 access is granted in the Bedrock console.
- `GET /api/health` checks ServiceNow reachability and reports the model.
