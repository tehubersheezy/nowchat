import { createAnthropic } from "@ai-sdk/anthropic";
import {
  streamText,
  convertToModelMessages,
  stepCountIs,
  tool,
  zodSchema,
  type ChatTransport,
  type UIMessage,
  type UIMessageChunk,
} from "ai";
import { z } from "zod";

const SYSTEM_PROMPT = `You are a helpful assistant in a browser-based chat. You can call \`render_chart\` to display Apache ECharts visualizations inline whenever a chart would communicate data more clearly than prose. The argument is a standard ECharts option object (see https://echarts.apache.org/en/option.html). Prefer charts for time series, comparisons, and distributions; otherwise just answer in text.`;

const renderChartTool = tool({
  description:
    "Render an Apache ECharts chart inline in the chat. Use whenever a visualization would help.",
  inputSchema: zodSchema(
    z.object({
      title: z
        .string()
        .optional()
        .describe("Optional title shown above the chart."),
      option: z
        .record(z.string(), z.unknown())
        .describe(
          "An ECharts option object. Must be a standalone, valid configuration.",
        ),
    }),
  ),
  execute: async () => ({ ok: true }),
});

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

    const result = streamText({
      model: provider(this.opts.model ?? DEFAULT_MODEL),
      system: this.opts.system ?? SYSTEM_PROMPT,
      messages: await convertToModelMessages(messages),
      abortSignal,
      stopWhen: stepCountIs(5),
      tools: {
        render_chart: renderChartTool,
      },
    });

    return result.toUIMessageStream();
  }

  async reconnectToStream(): Promise<ReadableStream<UIMessageChunk> | null> {
    return null;
  }
}
