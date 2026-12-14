/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Build label: vX.Y.Z (prod), staging-<sha7> (staging); absent locally. */
  readonly VITE_APP_VERSION?: string;
}
