interface ImportMetaEnv {
  readonly VITE_ELEVENLABS_SITE_AGENT_ID?: string;
  readonly VITE_ELEVENLABS_APP_AGENT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
