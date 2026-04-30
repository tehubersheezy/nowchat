import { createAnthropic } from "@ai-sdk/anthropic";
import {
  streamText,
  convertToModelMessages,
  stepCountIs,
  type ChatTransport,
  type UIMessage,
  type UIMessageChunk,
} from "ai";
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
  /**
   * Persona for tool/prompt scoping. Defaults to "all" (every tool exposed).
   * When persona detection or per-thread persona is wired up, supply it here.
   */
  persona?: Persona;
  /** Override the assembled system prompt entirely. Rarely needed. */
  system?: string;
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

    const { systemPrompt, tools } = buildAgentConfig(
      this.opts.persona ?? "all",
    );

    const result = streamText({
      model: provider(this.opts.model ?? DEFAULT_MODEL),
      system: this.opts.system ?? systemPrompt,
      messages: await convertToModelMessages(messages),
      abortSignal,
      stopWhen: stepCountIs(8),
      tools,
    });

    return result.toUIMessageStream();
  }

  async reconnectToStream(): Promise<ReadableStream<UIMessageChunk> | null> {
    return null;
  }
}
