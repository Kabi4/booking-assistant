import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, createParamDecorator } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify } from 'jose';

export interface AuthUser {
  id: string;
  email?: string;
}

const poolId = () => process.env.COGNITO_USER_POOL_ID ?? '';
const region = () => poolId().split('_')[0];
const issuer = () => `https://cognito-idp.${region()}.amazonaws.com/${poolId()}`;

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

/** Verifies a Cognito access token (signature, issuer, expiry, app client) and returns the user. */
export async function verifyAccessToken(token: string): Promise<AuthUser> {
  jwks ??= createRemoteJWKSet(new URL(`${issuer()}/.well-known/jwks.json`));
  const { payload } = await jwtVerify(token, jwks, { issuer: issuer() });
  if (payload.token_use !== 'access' || payload.client_id !== process.env.COGNITO_CLIENT_ID || !payload.sub) {
    throw new Error('wrong token');
  }
  return { id: payload.sub };
}

@Injectable()
export class AuthGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{ headers: Record<string, string | undefined>; user?: AuthUser }>();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException();
    try {
      req.user = await verifyAccessToken(token);
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser =>
  ctx.switchToHttp().getRequest<{ user: AuthUser }>().user,
);
