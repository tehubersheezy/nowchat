import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import {
  streamText,
  convertToModelMessages,
  stepCountIs,
  type UIMessage,
} from "ai";
import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { frontendTools } from "@assistant-ui/react-ai-sdk";
import { loadEnv } from "./env.js";
import { SnowClient } from "./snow/client.js";
import { buildServerTools } from "./agent/tools.js";
import { buildSystemPrompt, isRole } from "./agent/prompt.js";

const env = loadEnv();
const snow = new SnowClient(env);
const serverTools = buildServerTools(snow);

const bedrock = env.bedrockApiKey
  ? createAmazonBedrock({ region: env.bedrockRegion, apiKey: env.bedrockApiKey })
  : createAmazonBedrock({
      region: env.bedrockRegion,
      credentialProvider: fromNodeProviderChain(),
    });

interface ChatBody {
  messages: UIMessage[];
  system?: string;
  tools?: Record<string, unknown>;
  role?: string;
}

const app = new Hono();

app.post("/api/chat", async (c) => {
  let body: ChatBody;
  try {
    body = await c.req.json<ChatBody>();
  } catch {
    return c.json({ error: "Invalid JSON body" }, 400);
  }
  if (!Array.isArray(body.messages)) {
    return c.json({ error: "messages[] required" }, 400);
  }
  const { messages, system, tools, role } = body;

  const result = streamText({
    model: bedrock(env.bedrockModel),
    system: [buildSystemPrompt(isRole(role) ? role : "team_lead"), system]
      .filter(Boolean)
      .join("\n\n"),
    messages: await convertToModelMessages(messages),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    tools: { ...frontendTools((tools ?? {}) as any), ...serverTools },
    stopWhen: stepCountIs(12),
  });

  return result.toUIMessageStreamResponse({
    messageMetadata: ({ part }) => {
      if (part.type === "finish") return { usage: part.totalUsage };
      if (part.type === "finish-step") return { modelId: part.response.modelId };
      return undefined;
    },
  });
});

app.get("/api/health", async (c) => {
  try {
    await snow.queryTable({
      table: "sys_properties",
      fields: ["sys_id"],
      limit: 1,
    });
    return c.json({ ok: true, servicenow: "reachable", model: env.bedrockModel });
  } catch (err) {
    return c.json(
      { ok: false, servicenow: err instanceof Error ? err.message : String(err) },
      503,
    );
  }
});

// Production: serve the built frontend. Paths are relative to the process cwd
// (the server/ workspace when started via npm scripts).
app.use("/*", serveStatic({ root: "../web/dist" }));
app.get("*", serveStatic({ path: "../web/dist/index.html" }));

serve({ fetch: app.fetch, port: env.port }, (info) => {
  console.log(`nowchat server listening on :${info.port} (model: ${env.bedrockModel})`);
});
