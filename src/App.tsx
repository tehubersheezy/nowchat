import { useEffect, useMemo, useState } from "react";
import { AssistantRuntimeProvider } from "@assistant-ui/react";
import { useChatRuntime } from "@assistant-ui/react-ai-sdk";
import { Thread } from "@/components/assistant-ui/thread";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ChartToolUI } from "@/components/chart-tool";
import {
  BrowserAnthropicChatTransport,
  DEFAULT_MODEL,
  MODELS,
  type ModelId,
} from "@/lib/anthropic-transport";

const API_KEY_STORAGE = "nowchat:anthropic_api_key";
const MODEL_STORAGE = "nowchat:model";

const isModelId = (value: string): value is ModelId =>
  MODELS.some((m) => m.id === value);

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

function Chat({
  apiKey,
  model,
  onModelChange,
  onResetKey,
}: {
  apiKey: string;
  model: ModelId;
  onModelChange: (model: ModelId) => void;
  onResetKey: () => void;
}) {
  const transport = useMemo(
    () => new BrowserAnthropicChatTransport({ apiKey, model }),
    [apiKey, model],
  );
  const runtime = useChatRuntime({ transport });

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ChartToolUI />
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between border-b px-4 py-2 text-sm">
          <span className="font-medium">nowchat</span>
          <button
            type="button"
            onClick={onResetKey}
            className="text-muted-foreground hover:text-foreground"
          >
            Reset API key
          </button>
        </header>
        <div className="min-h-0 flex-1">
          <Thread />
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
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const storedKey = window.localStorage.getItem(API_KEY_STORAGE);
    if (storedKey) setApiKey(storedKey);

    const storedModel = window.localStorage.getItem(MODEL_STORAGE);
    if (storedModel && isModelId(storedModel)) setModel(storedModel);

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

  if (!hydrated) return null;
  return (
    <TooltipProvider>
      {apiKey ? (
        <Chat
          apiKey={apiKey}
          model={model}
          onModelChange={handleModelChange}
          onResetKey={handleReset}
        />
      ) : (
        <ApiKeyGate onSubmit={handleSubmit} />
      )}
    </TooltipProvider>
  );
}
