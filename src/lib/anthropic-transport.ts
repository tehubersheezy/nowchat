import { createAnthropic } from "@ai-sdk/anthropic";
import {
  streamText,
  convertToModelMessages,
  stepCountIs,
  tool,
  jsonSchema,
  type ChatTransport,
  type Tool as AISDKTool,
  type UIMessage,
  type UIMessageChunk,
} from "ai";
import type { AssistantRuntime } from "@assistant-ui/react";
import { buildAgentConfig, type Persona } from "@/lib/agent-config";

export const MODELS = [
  { id: "claude-opus-4-7", label: "Opus 4.7" },
  { id: "claude-sonnet-4-6", label: "Sonnet 4.6" },
  { id: "claude-haiku-4-5-20251001", label: "Haiku 4.5" },
] as const;

export type ModelId = (typeof MODELS)[number]["id"];

export const DEFAULT_MODEL: ModelId = "claude-sonnet-4-6";

export interface BrowserAnthropicTransportOptions {
  apiKey: string;
  model?: string;
  persona?: Persona;
  system?: string;
  /**
   * Returns the assistant runtime so the transport can read the runtime's
   * dynamic model context at request time — interactable-generated tools
   * (e.g. `update_workspace`) and any system-prompt additions live there,
   * not in the static config from `buildAgentConfig`.
   * Returns null if the runtime isn't ready yet (e.g. on first render).
   */
  getRuntime?: () => AssistantRuntime | null;
}

function isStandardSchema(value: unknown): boolean {
  return (
    typeof value === "object" && value !== null && "~standard" in value
  );
}

interface RuntimeToolShape {
  type?: string;
  description?: string;
  parameters?: unknown;
  execute?: (args: unknown, options: unknown) => Promise<unknown>;
}

function adaptRuntimeTools(
  modelTools: Record<string, unknown> | undefined,
): Record<string, AISDKTool> {
  if (!modelTools) return {};
  const adapted: Record<string, AISDKTool> = {};
  for (const [name, raw] of Object.entries(modelTools)) {
    const t = raw as RuntimeToolShape;
    if (t.type === "backend") continue;
    if (!t.parameters || typeof t.execute !== "function") continue;

    const inputSchema = isStandardSchema(t.parameters)
      ? t.parameters
      : jsonSchema(t.parameters as Parameters<typeof jsonSchema>[0]);

    adapted[name] = tool({
      description: t.description,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      inputSchema: inputSchema as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      execute: t.execute as any,
    });
  }
  return adapted;
}

export class BrowserAnthropicChatTransport
  implements ChatTransport<UIMessage>
{
  constructor(private readonly opts: BrowserAnthropicTransportOptions) {}

  async sendMessages(
    options: Parameters<ChatTransport<UIMessage>["sendMessages"]>[0],
  ): Promise<ReadableStream<UIMessageChunk>> {
    const { messages, abortSignal } = options;

    const provider = createAnthropic({
      apiKey: this.opts.apiKey,
      headers: {
        "anthropic-dangerous-direct-browser-access": "true",
      },
    });

    const { systemPrompt, tools: staticTools } = buildAgentConfig(
      this.opts.persona ?? "all",
    );

    const runtime = this.opts.getRuntime?.() ?? null;
    const modelContext = runtime?.thread.getModelContext();
    const runtimeTools = adaptRuntimeTools(
      modelContext?.tools as Record<string, unknown> | undefined,
    );

    const baseSystem = this.opts.system ?? systemPrompt;
    const mergedSystem = modelContext?.system
      ? `${baseSystem}\n\n${modelContext.system}`
      : baseSystem;

    const mergedTools = { ...staticTools, ...runtimeTools };

    const result = streamText({
      model: provider(this.opts.model ?? DEFAULT_MODEL),
      system: mergedSystem,
      messages: await convertToModelMessages(messages),
      abortSignal,
      stopWhen: stepCountIs(8),
      tools: mergedTools,
    });

    return result.toUIMessageStream({
      messageMetadata: ({ part }) => {
        if (part.type === "finish") {
          return { usage: part.totalUsage };
        }
        if (part.type === "finish-step") {
          return { modelId: part.response.modelId };
        }
        return undefined;
      },
    });
  }

  async reconnectToStream(): Promise<ReadableStream<UIMessageChunk> | null> {
    return null;
  }
}
