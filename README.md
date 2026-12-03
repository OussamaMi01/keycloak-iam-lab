# Keycloak IAM Lab — OIDC, JWT/JWKS validation and RBAC

A reproducible identity and API-security lab built around **Keycloak**, **PostgreSQL** and a **Node.js/Express** resource server. Keycloak issues RS256 access tokens; the API verifies the signature using the realm JWKS, validates issuer, audience, expiry and algorithm, then enforces realm-role authorization.

> **Scope:** this is a local development lab, not a production-ready identity deployment. The password grant is retained only to reproduce the original Postman/curl demonstration. See [Security boundaries and next steps](#security-boundaries-and-next-steps).

## What is included

| Capability | Implementation |
|---|---|
| Realm and users | `realm/iam-lab-realm.json` imports `iam-lab`, Alice (reader) and Bob (reader + admin); no passwords are embedded |
| Roles | `api-reader` and `api-admin` realm roles |
| OIDC client | Confidential `api-client`; client secret generated locally after import |
| Access-token claims | `realm_access.roles` and explicit `aud: api-client` mapper |
| JWT validation | RS256 only, JWKS signature, issuer, audience, expiry and 5-second clock tolerance |
| API authorization | Reader and admin routes; 401 for missing/invalid token and 403 for insufficient role |
| Baseline API hardening | Helmet headers, bounded JSON body, rate limiting, generic error responses |
| Testing | Unit/API authorization tests plus live Keycloak smoke-test script |
| Infrastructure | Docker Compose for Keycloak 26.8.2 and PostgreSQL 16; API runs locally with Node.js |

## Architecture

```text
                         ┌────────────────────────────┐
                         │ PostgreSQL 16              │
                         │ persistent Keycloak data   │
                         └─────────────▲──────────────┘
                                       │
┌──────────────────────┐    OIDC       │
│ User / Postman / CLI │ ───────────►  │  Keycloak 26.8.2
└──────────┬───────────┘               │  realm: iam-lab
           │ access token              └─────────────┬──────────────┘
           │ Bearer RS256 JWT                        │ JWKS
           ▼                                         ▼
┌─────────────────────────────────────────────────────────────────┐
│ Express API :3000                                                │
│ helmet → rate limit → JWT/JWKS verification → realm-role check   │
│ GET /api/v1/resources       requires api-reader or api-admin     │
│ GET /api/v1/admin/policies  requires api-admin                   │
└─────────────────────────────────────────────────────────────────┘
```

The API is intentionally run on the host in this version so that the issuer URL remains `http://localhost:8080/realms/iam-lab` both in the token and in the API's JWKS lookup. Containerizing the resource server requires a deliberate hostname/issuer arrangement; do not simply change the issuer to `http://keycloak:8080` while continuing to request tokens through `localhost`.

## Prerequisites

- Docker Engine with the Compose plugin
- Node.js 20 or newer and npm
- `curl` and `jq` for the live smoke tests

## Quick start

1. Create local secrets:

   ```bash
   cp config/.env.example .env
   ```

   Edit `.env` and replace the admin/database passwords with unique local values. Do not commit `.env`.

2. Start Keycloak and PostgreSQL (first startup imports the realm):

   ```bash
   docker compose up -d
   docker compose ps
   ```

   Open `http://localhost:8080`, sign in with the bootstrap admin credentials from `.env`, and select the `iam-lab` realm.

3. Set passwords for the imported lab users. In **Users → alice/bob → Credentials**, set a password manually. Keep the passwords out of Git and screenshots. Alice should have `api-reader`; Bob should have both `api-reader` and `api-admin`.

4. Generate a fresh client secret. In **Clients → api-client → Credentials**, copy the generated secret into `CLIENT_SECRET` in `.env`. The exported realm deliberately contains no client secret.

5. Install dependencies and start the API:

   ```bash
   npm install
   npm test
   npm start
   ```

   Direct dependency versions are pinned in `package.json`. After the first successful install, keep the generated `package-lock.json` in version control so transitive versions are locked too.

   The API listens on `http://127.0.0.1:3000`. Check `GET /health` before testing protected routes.

6. Load the environment variables into your shell, then run the live tests. In Bash/WSL:

   ```bash
   set -a
   source .env
   set +a
   npm run test:integration
   ```

The integration script obtains tokens for Alice and Bob without printing them, then checks reader access (200), reader-to-admin denial (403), admin access (200) and unauthenticated denial (401).

## API routes

| Method and route | Access policy | Expected result |
|---|---|---|
| `GET /health` | Public liveness check | 200 |
| `GET /api/v1/resources` | `api-reader` or `api-admin` | 200 for Alice and Bob |
| `GET /api/v1/admin/policies` | `api-admin` | 403 for Alice; 200 for Bob |
| Protected route without token | Authenticated access required | 401 |
| Protected route with invalid/expired/wrong-issuer/wrong-audience token | Valid access token required | 401 |
| Protected route with valid token but missing role | Required role required | 403 |

## Token and security design

The API does **not** merely decode JWT content. It verifies the RS256 signature against Keycloak's remote JWKS and validates `iss`, `aud`, `exp` and the accepted algorithm. `JWT_AUDIENCE` defaults to `api-client`; the realm export adds this audience to access tokens with an audience mapper. The API uses `realm_access.roles` to make the authorization decision.

- `401 Unauthorized`: no bearer token, malformed header, invalid signature, expired token, wrong issuer, or wrong audience.
- `403 Forbidden`: the token is valid but does not contain the role required by the route.
- Tokens and secrets are not included in API responses or application logs.
- The API binds to loopback by default. The Compose ports are also bound to loopback.
- Keycloak brute-force protection is enabled; self-registration is disabled; access-token lifespan is five minutes in this lab configuration.

## Repository layout

```text
keycloak-iam-lab/
├── compose.yaml
├── package.json
├── config/.env.example
├── realm/iam-lab-realm.json
├── src/
│   ├── app.js
│   ├── auth.js
│   └── server.js
├── tests/auth.test.js
├── scripts/smoke-test.sh
└── docs/
    ├── walkthrough.md
    ├── security-review.md
    └── images/                 # original lab screenshots
```

## Security boundaries and next steps

This lab is intentionally limited and must not be represented as production-ready:

1. **Replace the Resource Owner Password Credentials (direct grant) flow.** It remains enabled to reproduce the initial hands-on token request. For a real user-facing application, add a separate client using Authorization Code + PKCE (S256), then disable direct access grants. Do not use password grant for a production application.
2. **Harden deployment.** `start-dev`, HTTP, bootstrap credentials and the local Compose setup are for development only. Production requires TLS, a supported production Keycloak configuration, secret management, network restrictions, backups, monitoring and a reviewed reverse-proxy/hostname configuration.
3. **Tighten role scope.** The current lab uses realm roles and `fullScopeAllowed`. A next iteration should use explicit role-scope mappings or client roles and verify the resulting least-privilege access tokens.
4. **Add lifecycle/security scenarios.** Test password reset, account disablement, logout/session behavior, refresh-token handling, role removal, client-secret rotation and key rotation. Token revocation is not automatically equivalent to immediate invalidation of an already-issued self-contained JWT.
5. **Expand observability.** Add structured audit events with correlation IDs and safe metadata, and monitor Keycloak admin events and authentication failures without logging credentials or raw tokens.
6. **Add stronger integration tests.** The committed automated suite validates API policy behavior with a deterministic verifier; the shell smoke test validates the live Keycloak/JWKS path when the services are running. Tampered-signature, wrong-audience, wrong-issuer and expired-token cases should be added to a dedicated live test suite.

See [`docs/security-review.md`](docs/security-review.md) for the implementation review and [`docs/walkthrough.md`](docs/walkthrough.md) for the full setup.
