/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_TURN_CREDENTIALS_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
