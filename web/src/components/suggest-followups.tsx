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
