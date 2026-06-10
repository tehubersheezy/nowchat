import path from "node:path";

// Vars are NOWCHAT_-prefixed because Node's --env-file gives the inherited
// shell environment precedence over the file; unprefixed names like
// SN_USERNAME collide with globally exported ServiceNow tooling creds.
const REQUIRED = [
  "NOWCHAT_SN_INSTANCE",
  "NOWCHAT_SN_USERNAME",
  "NOWCHAT_SN_PASSWORD",
] as const;

// `tsx watch` drops Node's --env-file flag on hot-reload, so the env vanishes
// on the first file-change restart. Load the root .env here too (resolved from
// this module, not cwd) so the server survives restarts however it was
// launched. process.loadEnvFile doesn't override vars already in process.env,
// preserving the "inherited shell environment wins" precedence.
function loadEnvFile(): void {
  try {
    process.loadEnvFile(path.resolve(import.meta.dirname, "../../.env"));
  } catch {
    // .env may be absent (e.g. CI with real env vars exported); ignore.
  }
}

export interface Env {
  snInstance: string;
  snUsername: string;
  snPassword: string;
  bedrockRegion: string;
  bedrockModel: string;
  bedrockApiKey: string | undefined;
  port: number;
}

export function loadEnv(): Env {
  loadEnvFile();
  const missing = REQUIRED.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required env vars: ${missing.join(", ")}. Copy .env.example to .env and fill them in.`,
    );
  }
  return {
    snInstance: process.env.NOWCHAT_SN_INSTANCE!.replace(/\/+$/, ""),
    snUsername: process.env.NOWCHAT_SN_USERNAME!,
    snPassword: process.env.NOWCHAT_SN_PASSWORD!,
    bedrockRegion: process.env.NOWCHAT_BEDROCK_REGION ?? "us-east-1",
    bedrockModel:
      process.env.NOWCHAT_BEDROCK_MODEL ?? "us.anthropic.claude-opus-4-8",
    bedrockApiKey: process.env.AWS_BEARER_TOKEN_BEDROCK || undefined,
    port: Number(process.env.NOWCHAT_PORT ?? 3001),
  };
}
