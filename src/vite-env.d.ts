/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ANTHROPIC_API_KEY?: string;
  readonly VITE_SN_INSTANCE?: string;
  readonly VITE_SN_USERNAME?: string;
  readonly VITE_SN_PASSWORD?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
