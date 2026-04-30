import { useEffect, useMemo, useState } from "react";
import {
  AssistantRuntimeProvider,
  AuiProvider,
  Suggestions,
  useAui,
} from "@assistant-ui/react";
import { useChatRuntime } from "@assistant-ui/react-ai-sdk";
import { Thread } from "@/components/assistant-ui/thread";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ChartToolUI } from "@/components/chart-tool";
import { CatalogFormToolUI } from "@/components/catalog-form-tool";
import { CatalogItemsToolUI } from "@/components/catalog-items-tool";
import { SnowSettings } from "@/components/snow-settings";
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

function ThreadWithSuggestions({
  suggestions,
}: {
  suggestions: ReturnType<typeof buildAgentConfig>["suggestions"];
}) {
  const aui = useAui({
    suggestions: Suggestions(
      suggestions.map((s) => ({
        title: s.title,
        label: s.label,
        prompt: s.prompt,
      })),
    ),
  });
  return (
    <AuiProvider value={aui}>
      <Thread />
    </AuiProvider>
  );
}

function Chat({
  apiKey,
  model,
  persona,
  onModelChange,
  onPersonaChange,
  onResetKey,
}: {
  apiKey: string;
  model: ModelId;
  persona: Persona;
  onModelChange: (model: ModelId) => void;
  onPersonaChange: (persona: Persona) => void;
  onResetKey: () => void;
}) {
  const transport = useMemo(
    () => new BrowserAnthropicChatTransport({ apiKey, model, persona }),
    [apiKey, model, persona],
  );
  const runtime = useChatRuntime({ transport });
  const { suggestions } = useMemo(() => buildAgentConfig(persona), [persona]);

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ChartToolUI />
      <CatalogFormToolUI />
      <CatalogItemsToolUI />
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between border-b px-4 py-2 text-sm">
          <span className="font-medium">nowchat</span>
          <div className="flex items-center gap-4">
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
        <div className="min-h-0 flex-1">
          <ThreadWithSuggestions suggestions={suggestions} />
        </div>
        <footer className="flex items-center justify-end gap-2 border-t px-4 py-2 text-sm">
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
        </footer>
      </div>
    </AssistantRuntimeProvider>
  );
}

export default function App() {
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [model, setModel] = useState<ModelId>(DEFAULT_MODEL);
  const [persona, setPersona] = useState<Persona>("all");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const storedKey = window.localStorage.getItem(API_KEY_STORAGE);
    if (storedKey) setApiKey(storedKey);

    const storedModel = window.localStorage.getItem(MODEL_STORAGE);
    if (storedModel && isModelId(storedModel)) setModel(storedModel);

    const storedPersona = window.localStorage.getItem(PERSONA_STORAGE);
    if (storedPersona && isPersona(storedPersona)) setPersona(storedPersona);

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

  if (!hydrated) return null;
  return (
    <TooltipProvider>
      {apiKey ? (
        <Chat
          key={persona}
          apiKey={apiKey}
          model={model}
          persona={persona}
          onModelChange={handleModelChange}
          onPersonaChange={handlePersonaChange}
          onResetKey={handleReset}
        />
      ) : (
        <ApiKeyGate onSubmit={handleSubmit} />
      )}
    </TooltipProvider>
  );
}
