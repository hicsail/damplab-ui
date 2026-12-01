import { describe, expect, it } from 'vitest';
import { createAccessTokenGetter } from './accessToken';

/** The slice of keycloak-js the getter touches. updateToken may reject after the login-iframe check has cleared the token. */
function fakeKeycloak(over: Record<string, unknown> = {}) {
  const kc: any = { authenticated: true, token: 'tok-1', tokenParsed: { exp: 2000 }, updateToken: async () => false, ...over };
  return kc;
}
const clearLikeKeycloak = (kc: any) => { kc.authenticated = false; delete kc.token; delete kc.tokenParsed; };

describe('createAccessTokenGetter', () => {
  it('returns the live token', async () => {
    const kc = fakeKeycloak();
    const { getAccessToken } = createAccessTokenGetter(kc, () => 1_000_000);
    expect(await getAccessToken()).toBe('tok-1');
  });

  it('is undefined when nobody ever signed in', async () => {
    const kc = fakeKeycloak({ authenticated: false, token: undefined, tokenParsed: undefined });
    const { getAccessToken } = createAccessTokenGetter(kc, () => 1_000_000);
    expect(await getAccessToken()).toBeUndefined();
  });

  // The reload race: keycloak-js's session-iframe check answers "changed"/"error" while updateToken runs, clears the token, and
  // updateToken rejects. The old getter then returned the cleared token, so the request went out with an empty authorization header
  // and the backend said "No token found" -- though the access token we were holding was still valid.
  it('keeps using the last token while it is valid when keycloak clears it during a failed refresh', async () => {
    const kc = fakeKeycloak();
    kc.updateToken = async () => { clearLikeKeycloak(kc); throw new Error('Error while checking login iframe'); };
    const g = createAccessTokenGetter(kc, () => 1_000_000);
    g.remember();
    expect(await g.getAccessToken()).toBe('tok-1');
    // and still on the next call, now that keycloak says unauthenticated
    expect(await g.getAccessToken()).toBe('tok-1');
  });

  it('does not hand out a token that has expired', async () => {
    const kc = fakeKeycloak({ tokenParsed: { exp: 1000 } });
    kc.updateToken = async () => { clearLikeKeycloak(kc); throw new Error('x'); };
    const g = createAccessTokenGetter(kc, () => 1_000_000);
    g.remember();
    expect(await g.getAccessToken()).toBeUndefined();
  });

  it('prefers the refreshed token', async () => {
    const kc = fakeKeycloak({ tokenParsed: { exp: 1100 } });
    kc.updateToken = async () => { kc.token = 'tok-2'; kc.tokenParsed = { exp: 9000 }; return true; };
    const g = createAccessTokenGetter(kc, () => 1_000_000);
    g.remember();
    expect(await g.getAccessToken()).toBe('tok-2');
  });
});
