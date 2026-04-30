# nowchat

Browser-only AI chat for ServiceNow. No backend secrets — user supplies their
own Anthropic key + SN credentials via the UI; everything streams direct.

## Stack
- Vite 7 + React 19 + TypeScript + Tailwind v4 (no postcss/tailwind config; tokens in `src/index.css` via `@theme`)
- assistant-ui (shadcn-style components in `src/components/`) + AI SDK v6 + `@ai-sdk/anthropic`
- ECharts for visualizations

## Architectural anchor
**Static-only deploy. There is no server.** Browser → Anthropic direct via
custom AI SDK transport (`src/lib/anthropic-transport.ts`). ServiceNow CORS
handled by a Vite-dev plugin proxy (`vite.config.ts`) that reads
`X-Snow-Instance` header per request. Don't suggest backend patterns.

## Agent composition (read this before changing tools or prompts)
- `src/lib/agent-config.ts` is the central registry: tool definitions, prompt
  blocks, suggestions, all keyed by `Persona` (`end_user` / `itil` /
  `leadership` / `all`). Transport takes optional `persona`, defaults to `all`.
- Designed for multi-agent — `delegate_to_X` tools would slot in here.
- Tool groups: `core`, `catalog_browse`, `catalog_submit`, `tickets_read`,
  `tickets_write`, `analytics`. Each persona maps to a subset.

## Tool conventions
- `render_*` tools = UI-rendering (chart, catalog_form, catalog_items). Each
  has a `makeAssistantToolUI` component in `src/components/`. **Exempt new
  render-tools from grouping** in `src/components/assistant-ui/thread.tsx`'s
  `groupBy` so they render inline.
- `sn_*` tools = SN data. Helpers in `src/lib/snow-client.ts`.

## Files of note
- `src/catalog/` — 1.7k LOC catalog form (UI policies, client scripts, 17
  variable renderers). Wired via `snow-client.ts`. Don't blindly refactor.
- `src/lib/snow-client.ts` — every SN HTTP call. Auth pulled from localStorage
  per-request.
- `skills/` — vendored assistant-ui guidance (read `skills/setup/SKILL.md`,
  `skills/runtime/SKILL.md` for AI SDK + assistant-ui patterns).

## Conventions
- shadcn copy-paste: components under `src/components/ui/` and
  `src/components/assistant-ui/` are owned and edited in place.
  `npx assistant-ui add` may overwrite — check git diff before re-running.
- localStorage keys namespaced `nowchat:*` (`anthropic_api_key`, `model`,
  `persona`, `snow:credentials`).
- Persona switching resets the thread via `key={persona}` on `<Chat>` —
  intentional, don't replace with imperative clearing.

## Commands
- `npm run dev` — Vite dev server (`:5173`)
- `npx tsc -b --force` — full typecheck (run after substantive changes)
- `npm run build` — typecheck + bundle
- Restart Vite (not HMR) when `vite.config.ts` or the SN proxy plugin changes.

## Gotchas
- `tsconfig.app.json` excludes `**/__tests__/**` and `**/*.test.*`; vitest
  isn't installed.
- Anthropic SDK browser usage requires `anthropic-dangerous-direct-browser-access: true`
  header (already set in the transport).
- `stopWhen: stepCountIs(8)` in the transport caps multi-step tool loops.
- A sandbox SN instance is available for live-API probing — ask Abey for
  instance + creds; don't commit them.
