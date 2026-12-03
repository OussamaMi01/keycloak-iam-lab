import { createRemoteJWKSet, jwtVerify } from 'jose';

const BEARER_PATTERN = /^Bearer\s+([^\s]+)$/i;

/**
 * Creates an authentication middleware for Keycloak-issued access tokens.
 * The verifier is injectable so the authorization behavior can be unit-tested
 * without a live Keycloak instance.
 */
export function createAuthMiddleware({
  issuer = process.env.OIDC_ISSUER,
  audience = process.env.JWT_AUDIENCE || 'api-client',
  verifyAccessToken,
} = {}) {
  if (!verifyAccessToken) {
    if (!issuer) {
      throw new Error('OIDC_ISSUER is required to verify access tokens');
    }

    const normalizedIssuer = issuer.replace(/\/$/, '');
    const jwks = createRemoteJWKSet(
      new URL(`${normalizedIssuer}/protocol/openid-connect/certs`),
    );

    verifyAccessToken = async (token) => {
      const { payload, protectedHeader } = await jwtVerify(token, jwks, {
        issuer: normalizedIssuer,
        audience,
        algorithms: ['RS256'],
        clockTolerance: 5,
      });

      return { payload, protectedHeader };
    };
  }

  return async function authenticate(req, res, next) {
    const header = req.get('authorization') || '';
    const match = BEARER_PATTERN.exec(header);

    if (!match) {
      res.set('WWW-Authenticate', 'Bearer realm="api"');
      return res.status(401).json({ error: 'Missing or malformed bearer token' });
    }

    try {
      const verified = await verifyAccessToken(match[1]);
      const payload = verified?.payload ?? verified;

      if (!payload || typeof payload !== 'object' || typeof payload.sub !== 'string') {
        res.set('WWW-Authenticate', 'Bearer error="invalid_token"');
        return res.status(401).json({ error: 'Invalid access token' });
      }

      const roles = payload.realm_access?.roles;
      req.auth = {
        subject: payload.sub,
        username: payload.preferred_username || null,
        issuer: payload.iss || null,
        audience: payload.aud || null,
        roles: Array.isArray(roles) ? roles.filter((role) => typeof role === 'string') : [],
        tokenId: payload.jti || null,
      };

      return next();
    } catch (error) {
      // Do not log or return the token, claims, secret material, or raw JOSE error.
      const reason = error?.code || error?.name || 'TOKEN_VERIFICATION_FAILED';
      console.warn(`Access-token verification rejected (${reason})`);
      res.set('WWW-Authenticate', 'Bearer error="invalid_token"');
      return res.status(401).json({ error: 'Invalid or expired access token' });
    }
  };
}

export function requireRealmRole(...requiredRoles) {
  if (requiredRoles.length === 0 || requiredRoles.some((role) => typeof role !== 'string' || !role)) {
    throw new TypeError('requireRealmRole needs at least one non-empty role name');
  }

  return function authorize(req, res, next) {
    const grantedRoles = req.auth?.roles || [];
    const hasRequiredRole = requiredRoles.some((role) => grantedRoles.includes(role));

    if (!hasRequiredRole) {
      return res.status(403).json({
        error: 'Forbidden: insufficient role permissions',
        requiredAnyOf: requiredRoles,
      });
    }

    return next();
  };
}
