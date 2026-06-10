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
