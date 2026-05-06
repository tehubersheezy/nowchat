import { useRef, useState } from "react";
import { z } from "zod";
import { generateObject } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { useAui, useAuiEvent, useAuiState } from "@assistant-ui/react";
import type { ThreadMessage } from "@assistant-ui/react";
import { Button } from "@/components/ui/button";

const API_KEY_STORAGE = "nowchat:anthropic_api_key";
const PERSONA_STORAGE = "nowchat:persona";
const FOLLOWUP_MODEL = "claude-haiku-4-5-20251001";

const responseSchema = z.object({
  items: z
    .array(
      z.object({
        label: z.string().max(60),
        prompt: z.string(),
      }),
    )
    .min(1)
    .max(3),
});

interface FollowUp {
  label: string;
  prompt: string;
}

function summarizeMessages(messages: readonly ThreadMessage[]): string {
  const tail = messages.slice(-8);
  return tail
    .map((msg) => {
      const text = msg.content
        .map((part) => {
          if (part.type === "text") return part.text;
          if (part.type === "tool-call")
            return `[tool: ${part.toolName}${part.toolName === "update_workspace" && (part.args as { artifact?: { kind?: string } })?.artifact?.kind ? ` → ${(part.args as { artifact: { kind: string } }).artifact.kind}` : ""}]`;
          return "";
        })
        .filter(Boolean)
        .join(" ")
        .trim();
      return text ? `${msg.role}: ${text.slice(0, 600)}` : null;
    })
    .filter(Boolean)
    .join("\n\n");
}

export function FollowUpSuggestions() {
  const api = useAui();
  const isRunning = useAuiState((s) => s.thread.isRunning);
  const [suggestions, setSuggestions] = useState<FollowUp[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  useAuiEvent("thread.runStart", () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setSuggestions([]);
  });

  useAuiEvent("thread.runEnd", () => {
    const apiKey = window.localStorage.getItem(API_KEY_STORAGE);
    if (!apiKey) return;
    const persona =
      window.localStorage.getItem(PERSONA_STORAGE) ?? "all";

    const messages = api.thread().getState().messages;
    if (messages.length === 0) return;

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    const transcript = summarizeMessages(messages);
    if (!transcript) return;

    const provider = createAnthropic({
      apiKey,
      headers: { "anthropic-dangerous-direct-browser-access": "true" },
    });

    void generateObject({
      model: provider(FOLLOWUP_MODEL),
      schema: responseSchema,
      abortSignal: ctrl.signal,
      prompt: `You are suggesting 2–3 short follow-up questions the user might naturally ask next, given the conversation below. Rules:
- Specific and actionable, not generic ("Show by group" beats "Tell me more")
- Don't repeat what's already been asked
- Keep labels under 40 characters; the prompt is the full message sent on click
- For a "${persona}" persona: end_user asks about catalog/own requests, itil about work queues/tickets, leadership about trends/KPIs/breakdowns
- Return null if no useful follow-ups apply (e.g., conversation just ended on a clarifying question)

Conversation:
${transcript}`,
    })
      .then((result) => {
        if (ctrl.signal.aborted) return;
        setSuggestions(result.object.items);
      })
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        console.warn("[FollowUpSuggestions] generation failed:", e);
      });
  });

  if (suggestions.length === 0 || isRunning) return null;

  return (
    <div className="flex flex-wrap justify-center gap-2 px-2 pb-2">
      {suggestions.map((s) => (
        <Button
          key={s.prompt}
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full"
          onClick={() => {
            api.thread().append({
              role: "user",
              content: [{ type: "text", text: s.prompt }],
            });
          }}
        >
          {s.label}
        </Button>
      ))}
    </div>
  );
}
