/** The slice of keycloak-js the token getter touches. */
export interface KeycloakTokenSource {
  authenticated?: boolean;
  token?: string;
  tokenParsed?: { exp?: number };
  updateToken: (minValidity: number) => Promise<boolean>;
}

/** Seconds before expiry at which a remembered token is no longer handed out. */
const SKEW_SECONDS = 5;

/**
 * Builds the getter every GraphQL request awaits for its Bearer token.
 *
 * keycloak-js clears its own token (and flips `authenticated` to false) whenever the session-check iframe answers anything but
 * "unchanged" -- including "error", and including a check that lands right after a page reload -- and `updateToken` rejects in
 * that case. Returning `keycloak.token` afterwards sent an empty authorization header, which the backend answers with "No token
 * found", even though the access token we had a moment ago is a signed JWT that stays valid until its own `exp`. So the last token
 * seen is remembered with its expiry and still used while it is valid; once it has expired the caller gets `undefined`, as before.
 */
export function createAccessTokenGetter(kc: KeycloakTokenSource, nowMs: () => number = Date.now) {
  let last: { token: string; exp: number } | undefined;

  const remember = () => {
    if (kc.token && typeof kc.tokenParsed?.exp === 'number') last = { token: kc.token, exp: kc.tokenParsed.exp };
  };
  const remembered = () => (last && last.exp - SKEW_SECONDS > nowMs() / 1000 ? last.token : undefined);

  const getAccessToken = async (): Promise<string | undefined> => {
    if (!kc.authenticated) return remembered();
    try {
      await kc.updateToken(30);
    } catch (error) {
      const e = error as { name?: string; message?: string } | null;
      console.error(`Failed to refresh token: ${e?.name}: ${e?.message}`);
    }
    remember();
    return kc.token ?? remembered();
  };

  return { getAccessToken, remember };
}
