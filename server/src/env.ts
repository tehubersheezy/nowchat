const REQUIRED = ["SN_INSTANCE", "SN_USERNAME", "SN_PASSWORD"] as const;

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
  const missing = REQUIRED.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required env vars: ${missing.join(", ")}. Copy .env.example to .env and fill them in.`,
    );
  }
  return {
    snInstance: process.env.SN_INSTANCE!.replace(/\/+$/, ""),
    snUsername: process.env.SN_USERNAME!,
    snPassword: process.env.SN_PASSWORD!,
    bedrockRegion: process.env.BEDROCK_REGION ?? "us-east-1",
    bedrockModel: process.env.BEDROCK_MODEL ?? "us.anthropic.claude-opus-4-8",
    bedrockApiKey: process.env.AWS_BEARER_TOKEN_BEDROCK || undefined,
    port: Number(process.env.PORT ?? 3001),
  };
}
