/**
 * Which build this is (R11): the release tag in prod (v0.10.0), `staging-<sha7>` on staging, `dev`
 * locally. Set by the Docker build arg VITE_APP_VERSION; every bug report sends it as Canvas Ver.
 */
export function appVersionLabel(raw?: string | null): string {
  return String(raw ?? '').trim() || 'dev';
}

export const APP_VERSION = appVersionLabel(import.meta.env.VITE_APP_VERSION);
