import { createContext } from "react";
import Keycloak from "keycloak-js";
import { CustomerCategory, deriveCustomerCategory, isExternalCustomerClaims, isInternalCustomerClaims } from "../utils/customerCategory";

export interface UserContextProps {
  keycloak: any;
  userProps: UserProps;
}
export interface UserProps {
  isAuthenticated: boolean;
  isDamplabStaff?: boolean;
  /**
   * Resolved server-side by the `myPermissions` query. The role -> permission table
   * lives only in the backend: the two packages share no code, so a copy here would
   * drift. The UI asks for the answer instead of computing it.
   */
  permissions?: string[];
  /**
   * The same list with staff-flavoured roles removed — what the Client View toggle
   * previews. `useEffectiveUser` swaps `permissions` for this. A UI illusion: the
   * real token is unchanged and retains full backend authority.
   */
  customerPermissions?: string[];
  /**
   * False when the permissions fetch failed. `usePermissions` falls back to the
   * legacy staff boolean in that case rather than hiding everything.
   */
  permissionsLoaded?: boolean;
  isInternalCustomer?: boolean;
  isExternalCustomer?: boolean;
  customerCategory?: CustomerCategory;
  subject?: string;
  roles?: string[];
  /**
   * Whether this account sees the Biosecurity block. Shown unless an admin has
   * hidden it. A missing answer (older backend, failed lookup) stays shown.
   */
  showBiosecurity?: boolean;
  // access token is refreshed as necessary and passed to the backend in graphql queries.
  getAccessToken: () => Promise<string | undefined>;
  idTokenParsed?: TokenClaims;
}
export interface TokenClaims {
  preferred_username?: string;
  email?: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  email_verified?: boolean;
}

/**
 * Fetch the caller's resolved permissions with a plain `fetch`.
 *
 * Deliberately not Apollo: this runs during module evaluation, inside the
 * top-level `await initKeycloak()` below, and the Apollo client is not created
 * until `root.tsx` renders. Deliberately not `getAccessToken()` either — that
 * burns an `updateToken(30)` round trip on a token we just obtained.
 *
 * Folded into the same top-level await on purpose. That await is what lets both
 * route guards be a bare two-state ternary: by the time any component renders, the
 * user is fully known. Fetching permissions later would make every gated route
 * bounce to home on a hard refresh.
 */
async function fetchPermissions(
  token: string | undefined,
  /**
   * Ask for `myPermissions.roles` too. Only the dev-bypass path needs it (see
   * `warnOnDevRoleDrift`), and requesting a field the deployed backend does not yet
   * have would fail the whole query and drop the caller to the legacy staff
   * boolean — so the authenticated path deliberately does not ask for it.
   */
  includeRoles = false
): Promise<{ effective: string[]; asCustomer: string[]; roles: string[]; customerCategory?: CustomerCategory; showBiosecurity: boolean } | null> {
  const endpoint = import.meta.env.VITE_BACKEND;
  if (!endpoint) return null;

  const ask = async (suffix: string): Promise<any | null> => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        query: `{ myPermissions { effective asCustomer${includeRoles ? ' roles' : ''}${suffix} } }`,
      }),
    });
    if (!res.ok) return null;
    const body = await res.json();
    // An unknown field fails the whole query, not just that field — which would
    // drop the caller to the legacy staff boolean. Treat any error as "this
    // backend may be older" and let the caller retry without the new field.
    if (body?.errors?.length) return null;
    return body?.data?.myPermissions ?? null;
  };

  try {
    // `customerCategory` and `showBiosecurity` are newer than some deployed
    // backends. Asking for them and falling back keeps a UI that reaches an
    // older server from losing its permissions entirely.
    const permissions =
      (await ask(' customerCategory showBiosecurity')) ??
      (await ask(' customerCategory')) ??
      (await ask(''));
    if (!permissions) return null;
    return {
      effective: permissions.effective ?? [],
      asCustomer: permissions.asCustomer ?? [],
      roles: permissions.roles ?? [],
      customerCategory: permissions.customerCategory ?? undefined,
      showBiosecurity: permissions.showBiosecurity !== false,
    };
  } catch (error) {
    console.error('Failed to fetch permissions:', error);
    return null;
  }
}

const keycloak = new Keycloak({
  url: import.meta.env.VITE_KEYCLOAK_URL,
  realm: import.meta.env.VITE_KEYCLOAK_REALM,
  clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID,
});

async function getAccessToken() : Promise<string | undefined> {
  if (!keycloak.authenticated) {
    return undefined;
  }
  try {
    await keycloak.updateToken(30);
  } catch (error) {
    const e = error as { name?: string; message?: string } | null;
    console.error(`Failed to refresh token: ${e?.name}: ${e?.message}`);
  }
  return keycloak.token;
}


/** When true, skip Keycloak and act as a logged-in staff user (for local dev with backend DISABLE_AUTH=true). */
const isAuthDisabled = import.meta.env.VITE_DISABLE_AUTH === 'true';

/**
 * Shout when the two halves of the local auth bypass disagree.
 *
 * Only the *backend's* DEV_AS_ROLES decides what `myPermissions` returns, so if
 * VITE_DEV_AS_ROLES says something else the UI renders one role's menu and chips
 * while every gate is evaluated against another — and a per-role walkthrough
 * silently tests the wrong role. Loud is the whole point; this is dev-only code.
 */
function warnOnDevRoleDrift(uiRoles: string[], serverRoles: string[] | undefined): void {
  if (serverRoles === undefined) return;
  const norm = (roles: string[]) => [...roles].map((r) => r.trim()).filter(Boolean).sort().join(',');
  if (norm(uiRoles) === norm(serverRoles)) return;
  console.error(
    '[auth bypass] VITE_DEV_AS_ROLES and the backend\'s DEV_AS_ROLES disagree.\n' +
      `  frontend (VITE_DEV_AS_ROLES): [${uiRoles.join(', ') || '<none>'}]\n` +
      `  backend  (DEV_AS_ROLES):     [${serverRoles.join(', ') || '<none>'}]\n` +
      'Permissions come from the backend, so the menu and role chips you see are for the frontend value ' +
      'while every gate resolves against the backend one. Set both to the same value before trusting a ' +
      'role walkthrough. See CLAUDE.md, "Local auth bypass".'
  );
}

async function initKeycloak(): Promise<UserProps | null> {
  // Do not attempt to initialize during SSR
  if (typeof window === 'undefined') {
    return null;
  }
  if (isAuthDisabled) {
    // Ask the backend what these roles may do rather than hardcoding a second copy
    // of the table: its own DISABLE_AUTH branch synthesises a user from DEV_AS_ROLES
    // and answers accordingly. Keep VITE_DEV_AS_ROLES in step with DEV_AS_ROLES;
    // it is only responsible for the staff flag and the role chips here.
    const devRoles = (import.meta.env.VITE_DEV_AS_ROLES ?? 'damplab-staff')
      .split(',')
      .map((r: string) => r.trim())
      .filter(Boolean);
    const permissions = await fetchPermissions(undefined, true);
    warnOnDevRoleDrift(devRoles, permissions?.roles);
    // Derive the pricing tier from VITE_DEV_AS_ROLES exactly as the authenticated
    // path derives it from the token. This used to be hardcoded to "no category",
    // which stopped mattering the moment the server began resolving prices *by*
    // category: an internal-customer walkthrough would render a blank price
    // locally while production showed the internal rate. The bypass has to
    // impersonate the pricing group too, not just the access role.
    const devCategory = deriveCustomerCategory(devRoles);
    return {
      isAuthenticated: true,
      isDamplabStaff: devRoles.includes('damplab-staff'),
      isInternalCustomer: isInternalCustomerClaims(devRoles),
      isExternalCustomer: isExternalCustomerClaims(devRoles),
      customerCategory: devCategory,
      roles: devRoles,
      // Matches AuthRolesGuard.devUser()'s sub. Without it, ownership-scoped UI
      // (e.g. "cancel only your own booking") is dead under the bypass, because
      // nothing would ever equal the owner's sub.
      subject: 'dev',
      showBiosecurity: permissions?.showBiosecurity !== false,
      permissions: permissions?.effective ?? [],
      customerPermissions: permissions?.asCustomer ?? [],
      permissionsLoaded: permissions !== null,
      getAccessToken: async () => undefined,
      idTokenParsed: { email: 'dev@local', name: 'Dev User' },
    } as UserProps;
  }
  try {
    await keycloak.init({
      onLoad: "check-sso",
      // The session-status iframe cleared the token on reload (any answer but "unchanged"), so requests went out with no token: "No token found".
      checkLoginIframe: false,
      silentCheckSsoRedirectUri: `${window.location.origin}/silent-check-sso.html`,
    });
    const roles: string[] = keycloak.realmAccess?.roles ?? [];
    const groups: string[] = Array.isArray((keycloak.tokenParsed as any)?.groups)
      ? ((keycloak.tokenParsed as any).groups as string[])
      : [];
    // Roles and groups are matched the same way, and the precedence lives in one
    // place shared with the invoice/estimate paths -- see utils/customerCategory.
    const allGroupLikeClaims = [...roles, ...groups];
    const isInternalCustomer = isInternalCustomerClaims(allGroupLikeClaims);
    const isExternalCustomer = isExternalCustomerClaims(allGroupLikeClaims);
    const tokenCustomerCategory = deriveCustomerCategory(allGroupLikeClaims);
    // Same top-level await as the Keycloak init, so permissions are known before
    // any component renders and the route guards stay two-state.
    const permissions = keycloak.authenticated ? await fetchPermissions(keycloak.token) : null;
    // The server's answer wins.
    //
    // Pricing lives on Keycloak *groups*, and groups reach a token only when the
    // realm's client carries a Group Membership mapper — nothing in either
    // package configures or can verify that. Deriving from the token alone
    // therefore showed, say, an academic customer the fallback price on the
    // canvas while the SOW billed them correctly, because the server resolves the
    // same question against the Admin API. The token derivation stays as the
    // fallback for an older backend that cannot answer.
    const customerCategory = permissions?.customerCategory ?? tokenCustomerCategory;
    return {
      isAuthenticated: keycloak.authenticated,
      isDamplabStaff: keycloak.realmAccess?.roles.includes("damplab-staff"),
      isInternalCustomer,
      isExternalCustomer,
      customerCategory,
      subject: keycloak.subject,
      showBiosecurity: permissions?.showBiosecurity !== false,
      roles: roles,
      permissions: permissions?.effective ?? [],
      customerPermissions: permissions?.asCustomer ?? [],
      permissionsLoaded: permissions !== null,
      getAccessToken: getAccessToken,
      idTokenParsed: keycloak.idTokenParsed,
    } as UserProps;
  } catch (error) {
    console.error("Failed to initialize keycloak adapter:", error);
    return {
      isAuthenticated: false,
    } as UserProps;
  }
}

export const UserContext = createContext({
  keycloak: keycloak,
  userProps: await initKeycloak(),
} as UserContextProps);