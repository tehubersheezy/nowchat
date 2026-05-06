import { useAui } from "@assistant-ui/react";
import { DownloadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ModelId } from "@/lib/anthropic-transport";
import type { Persona } from "@/lib/agent-config";

interface Props {
  persona: Persona;
  model: ModelId;
  viewMode: "thread" | "sidebar";
}

export function ExportTranscriptButton({ persona, model, viewMode }: Props) {
  const api = useAui();

  const handleExport = () => {
    const thread = api.thread();
    const state = thread.getState();
    const interactables = api.interactables().getState();

    const payload = {
      exported_at: new Date().toISOString(),
      context: {
        persona,
        model,
        viewMode,
      },
      thread: {
        messages: state.messages,
        suggestions: state.suggestions,
        repository: thread.export(),
      },
      interactables: Object.fromEntries(
        Object.entries(interactables.definitions).map(([id, def]) => [
          id,
          { name: def.name, state: def.state, selected: def.selected },
        ]),
      ),
    };

    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nowchat-transcript-${new Date()
      .toISOString()
      .replace(/[:.]/g, "-")}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      onClick={handleExport}
      aria-label="Export transcript as JSON"
      title="Export transcript"
    >
      <DownloadIcon />
    </Button>
  );
}
