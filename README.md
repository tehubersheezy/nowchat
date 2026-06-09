# nowchat

> A browser-only AI chat assistant for ServiceNow. Order from the catalog,
> work tickets, or explore your data — all in one conversation, with charts,
> diagrams, and live ServiceNow forms rendered inline.

There is no backend. The page talks directly to Anthropic and to your
ServiceNow instance. Users supply their own API key and credentials through
the UI; nothing is stored on a server.

![nowchat empty state](docs/images/layout-sidebar-mode.png)

---

## Highlights

- **Three personas, one chat surface.** End user, ITIL fulfiller, leadership —
  each gets a tailored toolset and prompt.
- **Inline rich content.** A side workspace pane renders ECharts visualizations,
  Mermaid diagrams, browsable catalog cards, and real ServiceNow catalog order
  forms (with UI policies and client scripts honored), all updating live as the
  model streams.
- **Bring your own keys.** Anthropic API key + ServiceNow credentials live in
  your browser's `localStorage` only. No backend, no telemetry, no data leaves
  your machine except to those two endpoints.
- **Persona-aware composition.** Tools, prompt blocks, and the workspace
  artifact schema are all gated by persona — defense in depth for agent
  capability scoping.

## Screenshots

### Generating a complex chart

The leadership persona aggregates data via the ServiceNow Aggregate API,
streams an ECharts option object into the workspace, and writes its
commentary while the chart is still rendering.

![Generating a chart](docs/images/screenshot-chart.png)

### Ordering an iPhone from the Service Catalog

A natural-language request resolves to the right `sc_cat_item`, then the
real catalog order form is rendered live in the workspace — variables,
UI policies, and client scripts all honored.

![Ordering an iPhone](docs/images/screenshot-iphone-order.png)

## What it does

Three personas, one chat surface:

- **End user** — browse the Service Catalog, submit requests through real
  catalog forms, check the status of your own tickets.
- **ITIL fulfiller** — query, update, comment on, reassign, and resolve
  incidents and other records using semantic tools.
- **Leadership** — explore Performance Analytics indicators, scorecards, and
  ad-hoc aggregates as charts and diagrams. Also retains end-user catalog
  access — leaders are employees too.

The assistant chooses tools based on intent and renders rich content into a
side **workspace** pane that updates live as the model streams.

## Quickstart

```bash
git clone https://github.com/tehubersheezy/nowchat.git
cd nowchat
npm install
npm run dev
```

Open http://localhost:5173 and you'll be prompted for:

1. **Anthropic API key** — get one at https://console.anthropic.com.
   Stored in your browser's `localStorage` only.
2. **ServiceNow instance URL + credentials** — e.g. `https://devXXXXX.service-now.com`
   plus a username and password. Also localStorage-only.

Pick a persona from the toolbar (End User / ITIL / Leadership / All) and
start a conversation.

### Try it

| Prompt                                                          | What happens                                |
| --------------------------------------------------------------- | ------------------------------------------- |
| *"I need to order a new laptop."*                               | Catalog browse → live order form            |
| *"What's in my queue right now?"*                               | ITIL queue view, sorted oldest first        |
| *"Show active incidents grouped by priority as a donut chart."* | ECharts donut in the workspace              |
| *"Show MTTR trend for the last 90 days."*                       | Performance Analytics line chart with target line |

## Configuration

| Setting           | Where                                    | Default             |
| ----------------- | ---------------------------------------- | ------------------- |
| Anthropic API key | UI settings → localStorage               | (required)          |
| Model             | UI settings (`nowchat:model` key)        | `claude-sonnet-4-6` |
| Persona           | Toolbar (`nowchat:persona` key)          | `all`               |
| ServiceNow auth   | UI settings (`nowchat:snow:credentials`) | (required)          |

ServiceNow CORS is handled in dev by a Vite plugin proxy that reads an
`X-Snow-Instance` header per request — no `vite.config.ts` changes needed
when switching instances.

## How it's built

- **Vite 7 + React 19 + TypeScript + Tailwind v4**
- **[assistant-ui](https://github.com/assistant-ui/assistant-ui)** for chat
  primitives and the `workspace` interactable
- **[AI SDK v6](https://sdk.vercel.ai)** + **`@ai-sdk/anthropic`** with a
  custom browser transport (`src/lib/anthropic-transport.ts`) that streams
  direct to Anthropic
- **ECharts** for visualizations, **Mermaid** for diagrams
- Persona-aware tool / prompt / schema composition in
  `src/lib/agent-config.ts` and `src/components/workspace.tsx`

See [`CLAUDE.md`](./CLAUDE.md) for an architectural tour aimed at
contributors and AI coding assistants, and [`docs/proposal.md`](./docs/proposal.md)
for a writeup of the production deployment model (ServiceNow-hosted,
Bedrock-backed).

## Scripts

| Command           | What it does                          |
| ----------------- | ------------------------------------- |
| `npm run dev`     | Vite dev server on `:5173`            |
| `npm run build`   | TypeScript build + Vite bundle        |
| `npm run preview` | Preview the production bundle locally |

## Security notes

- Your Anthropic key and ServiceNow password live in `localStorage` on your
  machine and are sent only to those two services. **Don't run nowchat on a
  shared device.**
- Anthropic browser-direct usage requires
  `anthropic-dangerous-direct-browser-access: true`, which the transport
  sets automatically. This is appropriate for trusted, single-user setups
  (your laptop, an internal-only deployment); not for exposing nowchat to
  untrusted users.

## License

MIT — see [LICENSE](./LICENSE).
