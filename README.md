# nowchat

A chat workspace where IT operations leaders get a lay of the land from live
ServiceNow data. Ask in plain language; the agent queries your instance —
Table API, Aggregate API (GlideAggregate), and Performance Analytics — and
renders Apache ECharts visualizations on the fly in a workspace pane beside
the conversation.

![Incident volume line chart](docs/images/v2-line-chart.png)

The agent understands the ITSM data model (incidents, problems, changes,
requested items, affected CIs, SLAs) and proactively guides process owners,
team leads, and directors toward best-practice KPIs — MTTR, SLA attainment,
reopen rate, change success rate, emergency-change %, backlog aging, and
more. When a request is ambiguous it asks, with one-click follow-up chips.

![Follow-up chips and donut chart](docs/images/v2-followup-donut.png)

## Architecture

```
Browser ──────────────► Node backend (Hono) ─────► Amazon Bedrock
React 19 + assistant-ui   POST /api/chat            Claude Opus 4.8
ECharts workspace pane    AI SDK v6 agent loop
                          server-side tools ──────► ServiceNow REST
                          serves the built web app   (Table / Stats / PA)
```

- **Self-hosted, one process in production.** The backend serves the built
  frontend and routes both AI and ServiceNow calls. Credentials live in
  server env — nothing sensitive reaches the browser.
- **Server tools:** `sn_query_table`, `sn_aggregate`, `sn_get_scorecards`,
  `sn_search_indicators`, `sn_get_indicator_trend`, `sn_schema`, and
  `suggest_followups` (rendered as clickable chips in the thread).
- **Client tool:** the `update_workspace` interactable streams chart/diagram
  artifacts into the pane live.

## Quickstart

Requires Node 20.12+ and npm.

```bash
git clone https://github.com/tehubersheezy/nowchat.git
cd nowchat
cp .env.example .env   # fill in ServiceNow + Bedrock settings
npm install
npm run dev            # server on :3001, web on :5173
```

Open http://localhost:5173.

## Configuration

All vars are `NOWCHAT_`-prefixed so they never collide with ServiceNow/AWS
variables exported in your shell profile.

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `NOWCHAT_SN_INSTANCE` | yes | — | ServiceNow instance URL |
| `NOWCHAT_SN_USERNAME` | yes | — | ServiceNow user (read access to ITSM + PA tables) |
| `NOWCHAT_SN_PASSWORD` | yes | — | ServiceNow password |
| `NOWCHAT_BEDROCK_REGION` | no | `us-east-1` | Bedrock region |
| `NOWCHAT_BEDROCK_MODEL` | no | `us.anthropic.claude-opus-4-8` | Bedrock model / inference-profile ID |
| `AWS_BEARER_TOKEN_BEDROCK` | no | — | Bedrock API key; omit to use the standard AWS credential chain |
| `NOWCHAT_PORT` | no | `3001` | Server port |
| `NOWCHAT_API_ORIGIN` | no | derived from `NOWCHAT_PORT` | Dev-only: overrides the Vite proxy target for `/api` |

Your AWS account needs model access granted for the chosen Claude model in
the Bedrock console. Any Claude model on Bedrock works
(`us.anthropic.claude-sonnet-4-6` is a good lower-cost option).

## Production

```bash
npm run build   # builds web/dist and compiles the server
npm start       # serves app + API on NOWCHAT_PORT
```

**The server has no built-in authentication.** It exposes your ServiceNow
read access and Bedrock spend to anyone who can reach it — run it on a
trusted network or behind your own auth proxy (SSO gateway, reverse proxy
with OIDC, etc.).

## Development

- `npm run dev` — server (tsx watch) + web (Vite) concurrently
- `npm run typecheck` — both workspaces
- `npm run build` — web bundle + server compile

## License

MIT
