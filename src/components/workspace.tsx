import { SparklesIcon } from "lucide-react";
import { z } from "zod";
import {
  useAssistantInteractable,
  useInteractableState,
} from "@assistant-ui/react";
import { useMemo } from "react";
import {
  CatalogItemCard,
  EChart,
  Mermaid,
  type CatalogItemCardData,
} from "@/components/artifacts";
import CatalogItemForm from "@/catalog/CatalogItemForm";
import type { Persona } from "@/lib/agent-config";

const emptyArtifact = z.object({ kind: z.literal("empty") });

const chartArtifact = z.object({
  kind: z.literal("chart"),
  title: z.string().optional(),
  option: z
    .record(z.string(), z.unknown())
    .describe(
      "An ECharts option object. Must be a standalone, valid configuration.",
    ),
});

const mermaidArtifact = z.object({
  kind: z.literal("mermaid"),
  title: z.string().optional(),
  source: z
    .string()
    .describe(
      "Valid Mermaid source code (flowchart, sequenceDiagram, classDiagram, stateDiagram, erDiagram, gantt, journey, mindmap, gitGraph, pie).",
    ),
});

const catalogFormArtifact = z.object({
  kind: z.literal("catalog_form"),
  sys_id: z.string().describe("Catalog item sys_id."),
  title: z.string().optional(),
  instructions: z.string().optional(),
});

const catalogItemsArtifact = z.object({
  kind: z.literal("catalog_items"),
  title: z.string().optional(),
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
});

type ArtifactState =
  | z.infer<typeof emptyArtifact>
  | z.infer<typeof chartArtifact>
  | z.infer<typeof mermaidArtifact>
  | z.infer<typeof catalogFormArtifact>
  | z.infer<typeof catalogItemsArtifact>;

export interface WorkspaceState {
  artifact: ArtifactState;
}

export const INITIAL_WORKSPACE_STATE: WorkspaceState = {
  artifact: { kind: "empty" },
};

function buildArtifactSchema(persona: Persona) {
  const allowsCharts =
    persona === "all" || persona === "leadership" || persona === "itil";
  const allowsCatalog =
    persona === "all" ||
    persona === "end_user" ||
    persona === "itil" ||
    persona === "leadership";

  if (allowsCharts && allowsCatalog) {
    return z.discriminatedUnion("kind", [
      emptyArtifact,
      chartArtifact,
      mermaidArtifact,
      catalogFormArtifact,
      catalogItemsArtifact,
    ]);
  }
  if (allowsCharts) {
    return z.discriminatedUnion("kind", [
      emptyArtifact,
      chartArtifact,
      mermaidArtifact,
    ]);
  }
  if (allowsCatalog) {
    return z.discriminatedUnion("kind", [
      emptyArtifact,
      catalogFormArtifact,
      catalogItemsArtifact,
    ]);
  }
  return z.discriminatedUnion("kind", [emptyArtifact, chartArtifact]);
}

function buildWorkspaceSchema(persona: Persona) {
  return z.object({ artifact: buildArtifactSchema(persona) });
}

const PERSONA_DESCRIPTIONS: Record<Persona, string> = {
  all: "Persistent workspace pane shown beside the chat. Set artifact to populate it: { kind: 'chart', option } for ECharts visualizations, { kind: 'mermaid', source } for diagrams, { kind: 'catalog_form', sys_id } for ServiceNow order forms, { kind: 'catalog_items', items } for browsable catalog cards, or { kind: 'empty' } to clear. The pane updates live as you stream — partial updates merge into the artifact field.",
  end_user:
    "Persistent workspace pane shown beside the chat. Use for catalog flows: { kind: 'catalog_items', items } to display browsable cards, { kind: 'catalog_form', sys_id } to render an order form, or { kind: 'empty' } to clear. The pane updates live as you stream.",
  itil: "Persistent workspace pane shown beside the chat. Set artifact to populate it: charts ({ kind: 'chart', option }), diagrams ({ kind: 'mermaid', source }), catalog forms ({ kind: 'catalog_form', sys_id }), or catalog cards ({ kind: 'catalog_items', items }). Use { kind: 'empty' } to clear.",
  leadership:
    "Persistent workspace pane shown beside the chat. Set artifact to populate it: { kind: 'chart', option } for ECharts visualizations, { kind: 'mermaid', source } for diagrams, { kind: 'catalog_form', sys_id } for ServiceNow order forms, { kind: 'catalog_items', items } for browsable catalog cards, or { kind: 'empty' } to clear. The pane updates live as you stream.",
};

export function useWorkspaceInteractable(
  persona: Persona,
  selected: boolean,
): WorkspaceState {
  const schema = useMemo(() => buildWorkspaceSchema(persona), [persona]);
  const id = useAssistantInteractable("workspace", {
    description: PERSONA_DESCRIPTIONS[persona],
    stateSchema: schema,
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
      const opt = artifact.option as
        | { series?: unknown[] | unknown }
        | undefined;
      const series = opt?.series;
      const hasSeries = Array.isArray(series) && series.length > 0;
      if (!opt || typeof opt !== "object" || !hasSeries) {
        return <ArtifactStreamingPlaceholder label="Preparing chart…" />;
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

    case "mermaid": {
      if (!artifact.source) {
        return <ArtifactStreamingPlaceholder label="Preparing diagram…" />;
      }
      return (
        <div>
          {artifact.title ? (
            <h2 className="mb-3 text-base font-medium">{artifact.title}</h2>
          ) : null}
          <Mermaid source={artifact.source} />
        </div>
      );
    }

    case "catalog_form": {
      if (!artifact.sys_id) {
        return <ArtifactStreamingPlaceholder label="Loading catalog form…" />;
      }
      return (
        <div>
          {artifact.title ? (
            <h2 className="mb-3 text-base font-medium">{artifact.title}</h2>
          ) : null}
          {artifact.instructions ? (
            <p className="mb-4 text-sm text-muted-foreground">
              {artifact.instructions}
            </p>
          ) : null}
          <CatalogItemForm sysId={artifact.sys_id} />
        </div>
      );
    }

    case "catalog_items": {
      const items = (artifact.items ?? []) as CatalogItemCardData[];
      if (items.length === 0) {
        return <ArtifactStreamingPlaceholder label="Loading catalog items…" />;
      }
      return (
        <div>
          {artifact.title ? (
            <h2 className="mb-3 text-base font-medium">{artifact.title}</h2>
          ) : null}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((item) => (
              <CatalogItemCard key={item.sys_id} item={item} />
            ))}
          </div>
        </div>
      );
    }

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
          <SparklesIcon className="size-5" />
        </div>
        <div className="text-sm text-muted-foreground">
          When the assistant displays a chart, diagram, catalog item, or order
          form, it appears here.
        </div>
      </div>
    </div>
  );
}

function ArtifactStreamingPlaceholder({ label }: { label: string }) {
  return (
    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
      {label}
    </div>
  );
}

export function Workspace({ artifact }: { artifact: ArtifactState }) {
  if (artifact.kind === "empty") {
    return <WorkspaceEmpty />;
  }
  return (
    <div className="h-full overflow-auto p-6">
      <ArtifactView artifact={artifact} />
    </div>
  );
}
