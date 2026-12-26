import { UserManager, WebStorageStateStore } from "oidc-client-ts";

const poolId = process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID ?? "";
const clientId = process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID ?? "";
const domain = process.env.NEXT_PUBLIC_COGNITO_DOMAIN ?? "";

let manager: UserManager | undefined;

/** Browser-only. Authorization code flow + PKCE against the Cognito hosted UI; no client secret. */
export function getUserManager(): UserManager {
  manager ??= new UserManager({
    authority: `https://cognito-idp.${poolId.split("_")[0]}.amazonaws.com/${poolId}`,
    client_id: clientId,
    redirect_uri: `${window.location.origin}/auth/callback`,
    response_type: "code",
    scope: "openid email profile",
    userStore: new WebStorageStateStore({ store: window.sessionStorage }),
  });
  return manager;
}

/** Cognito has no standard end-session endpoint, so clear local state then hit its /logout URL. */
export async function logout() {
  await getUserManager().removeUser();
  const url = new URL(`https://${domain}/logout`);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("logout_uri", window.location.origin);
  window.location.assign(url.toString());
}
