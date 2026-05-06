import { useEffect, useMemo, useRef, useState } from "react";
import {
  AssistantRuntimeProvider,
  AuiProvider,
  Interactables,
  Suggestions,
  useAui,
  type AssistantRuntime,
} from "@assistant-ui/react";
import { useChatRuntime } from "@assistant-ui/react-ai-sdk";
import { PanelRightIcon } from "lucide-react";
import { Thread } from "@/components/assistant-ui/thread";
import { ContextDisplay } from "@/components/assistant-ui/context-display";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { SnowSettings } from "@/components/snow-settings";
import { Workspace, useWorkspaceInteractable } from "@/components/workspace";
import { WorkspaceToolUI } from "@/components/workspace-tool";
import { SuggestFollowupsToolUI } from "@/components/suggest-followups-tool";
import { ExportTranscriptButton } from "@/components/export-transcript-button";
import {
  BrowserAnthropicChatTransport,
  DEFAULT_MODEL,
  MODELS,
  type ModelId,
} from "@/lib/anthropic-transport";
import { buildAgentConfig, type Persona } from "@/lib/agent-config";

const API_KEY_STORAGE = "nowchat:anthropic_api_key";
const MODEL_STORAGE = "nowchat:model";
const PERSONA_STORAGE = "nowchat:persona";
const VIEW_MODE_STORAGE = "nowchat:viewMode";

type ViewMode = "thread" | "sidebar";

const isViewMode = (value: string): value is ViewMode =>
  value === "thread" || value === "sidebar";

const PERSONA_OPTIONS: Array<{ id: Persona; label: string }> = [
  { id: "all", label: "All personas" },
  { id: "end_user", label: "End user" },
  { id: "itil", label: "ITIL" },
  { id: "leadership", label: "Leadership" },
];

const isModelId = (value: string): value is ModelId =>
  MODELS.some((m) => m.id === value);

const isPersona = (value: string): value is Persona =>
  PERSONA_OPTIONS.some((p) => p.id === value);

function ApiKeyGate({ onSubmit }: { onSubmit: (key: string) => void }) {
  const [value, setValue] = useState("");
  const valid = value.trim().startsWith("sk-");

  return (
    <div className="flex h-full items-center justify-center bg-background p-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onSubmit(value.trim());
        }}
        className="w-full max-w-md space-y-4 rounded-lg border bg-card p-6 shadow-sm"
      >
        <div>
          <h1 className="text-xl font-semibold">nowchat</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Paste an Anthropic API key to start. The key is stored in your
            browser's localStorage and sent directly to Anthropic from your
            machine — no server in between.
          </p>
        </div>
        <input
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="sk-ant-..."
          autoFocus
          className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <button
          type="submit"
          disabled={!valid}
          className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Continue
        </button>
      </form>
    </div>
  );
}

interface ChatProps {
  apiKey: string;
  model: ModelId;
  persona: Persona;
  viewMode: ViewMode;
  onModelChange: (model: ModelId) => void;
  onPersonaChange: (persona: Persona) => void;
  onViewModeChange: (mode: ViewMode) => void;
  onResetKey: () => void;
}

function Chat(props: ChatProps) {
  const { apiKey, model, persona } = props;
  const runtimeRef = useRef<AssistantRuntime | null>(null);
  const transport = useMemo(
    () =>
      new BrowserAnthropicChatTransport({
        apiKey,
        model,
        persona,
        getRuntime: () => runtimeRef.current,
      }),
    [apiKey, model, persona],
  );
  const runtime = useChatRuntime({ transport });
  runtimeRef.current = runtime;

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ChatBody {...props} />
    </AssistantRuntimeProvider>
  );
}

function ChatBody(props: ChatProps) {
  const { persona } = props;
  const { suggestions } = useMemo(() => buildAgentConfig(persona), [persona]);
  const aui = useAui({
    suggestions: Suggestions(suggestions),
    interactables: Interactables(),
  });

  return (
    <AuiProvider value={aui}>
      <WorkspaceToolUI />
      <SuggestFollowupsToolUI />
      <ChatLayout {...props} />
    </AuiProvider>
  );
}

function ChatLayout({
  model,
  persona,
  viewMode,
  onModelChange,
  onPersonaChange,
  onViewModeChange,
  onResetKey,
}: ChatProps) {
  const sidebar = viewMode === "sidebar";
  const { artifact } = useWorkspaceInteractable(persona, sidebar);

  const [hasUnviewed, setHasUnviewed] = useState(false);
  const viewModeRef = useRef(viewMode);
  viewModeRef.current = viewMode;
  const isFirstArtifactRef = useRef(true);

  useEffect(() => {
    if (isFirstArtifactRef.current) {
      isFirstArtifactRef.current = false;
      return;
    }
    if (artifact.kind !== "empty" && viewModeRef.current === "thread") {
      setHasUnviewed(true);
    }
  }, [artifact]);

  useEffect(() => {
    if (viewMode === "sidebar") setHasUnviewed(false);
  }, [viewMode]);

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b px-4 py-2 text-sm">
        <span className="font-medium">nowchat</span>
        <div className="flex items-center gap-4">
          <Button
            type="button"
            variant={sidebar ? "secondary" : "ghost"}
            size="icon-sm"
            onClick={() => onViewModeChange(sidebar ? "thread" : "sidebar")}
            aria-label={sidebar ? "Collapse workspace" : "Open workspace pane"}
            aria-pressed={sidebar}
            className="relative"
          >
            <PanelRightIcon />
            {hasUnviewed ? (
              <span
                aria-hidden
                className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-primary ring-2 ring-background"
              />
            ) : null}
          </Button>
          <ExportTranscriptButton
            persona={persona}
            model={model}
            viewMode={viewMode}
          />
          <div className="flex items-center gap-2">
            <label
              htmlFor="persona-picker"
              className="text-muted-foreground"
            >
              Persona
            </label>
            <select
              id="persona-picker"
              value={persona}
              onChange={(e) => {
                if (isPersona(e.target.value))
                  onPersonaChange(e.target.value);
              }}
              className="rounded-md border bg-background px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {PERSONA_OPTIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <SnowSettings />
          <button
            type="button"
            onClick={onResetKey}
            className="text-muted-foreground hover:text-foreground"
          >
            Reset API key
          </button>
        </div>
      </header>
      <div
        className="min-h-0 flex-1 grid grid-rows-1 transition-[grid-template-columns] duration-200 ease-out"
        style={{
          gridTemplateColumns: sidebar ? "1fr 480px" : "0fr 1fr",
        }}
      >
        <div className="min-w-0 min-h-0 overflow-hidden border-r">
          <Workspace artifact={artifact} />
        </div>
        <div className="min-w-0 min-h-0 overflow-hidden">
          <Thread />
        </div>
      </div>
      <footer className="flex items-center justify-end gap-4 border-t px-4 py-2 text-sm">
        <ContextDisplay.Bar modelContextWindow={200_000} />
        <div className="flex items-center gap-2">
          <label htmlFor="model-picker" className="text-muted-foreground">
            Model
          </label>
          <select
            id="model-picker"
            value={model}
            onChange={(e) => {
              if (isModelId(e.target.value)) onModelChange(e.target.value);
            }}
            className="rounded-md border bg-background px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [model, setModel] = useState<ModelId>(DEFAULT_MODEL);
  const [persona, setPersona] = useState<Persona>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("thread");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const storedKey =
      window.localStorage.getItem(API_KEY_STORAGE) ??
      import.meta.env.VITE_ANTHROPIC_API_KEY ??
      null;
    if (storedKey) setApiKey(storedKey);

    const storedModel = window.localStorage.getItem(MODEL_STORAGE);
    if (storedModel && isModelId(storedModel)) setModel(storedModel);

    const storedPersona = window.localStorage.getItem(PERSONA_STORAGE);
    if (storedPersona && isPersona(storedPersona)) setPersona(storedPersona);

    const storedViewMode = window.localStorage.getItem(VIEW_MODE_STORAGE);
    if (storedViewMode && isViewMode(storedViewMode))
      setViewMode(storedViewMode);

    setHydrated(true);
  }, []);

  const handleSubmit = (key: string) => {
    window.localStorage.setItem(API_KEY_STORAGE, key);
    setApiKey(key);
  };

  const handleReset = () => {
    window.localStorage.removeItem(API_KEY_STORAGE);
    setApiKey(null);
  };

  const handleModelChange = (next: ModelId) => {
    window.localStorage.setItem(MODEL_STORAGE, next);
    setModel(next);
  };

  const handlePersonaChange = (next: Persona) => {
    window.localStorage.setItem(PERSONA_STORAGE, next);
    setPersona(next);
  };

  const handleViewModeChange = (next: ViewMode) => {
    window.localStorage.setItem(VIEW_MODE_STORAGE, next);
    setViewMode(next);
  };

  if (!hydrated) return null;
  return (
    <TooltipProvider>
      {apiKey ? (
        <Chat
          key={persona}
          apiKey={apiKey}
          model={model}
          persona={persona}
          viewMode={viewMode}
          onModelChange={handleModelChange}
          onPersonaChange={handlePersonaChange}
          onViewModeChange={handleViewModeChange}
          onResetKey={handleReset}
        />
      ) : (
        <ApiKeyGate onSubmit={handleSubmit} />
      )}
    </TooltipProvider>
  );
}
