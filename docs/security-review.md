# Security and completeness review

## What was already present in the supplied materials

- A Keycloak realm called `iam-lab`.
- Brute-force protection enabled; public registration disabled.
- Realm roles `api-reader` and `api-admin`.
- A confidential OIDC client called `api-client`.
- A realm-role protocol mapper that places roles under `realm_access.roles`.
- Screenshots documenting a token request and 200/403/401 API outcomes.

## Gaps in the supplied ZIP and realm export

| Gap | Why it mattered | Change made |
|---|---|---|
| No Node API source code | The README described middleware but the archive could not reproduce it | Added `src/auth.js`, `src/app.js`, `src/server.js` |
| No dependency manifest | No repeatable install/test commands | Added `package.json` and npm scripts |
| No Compose definition or DB config | The README referred to services that were absent | Added `compose.yaml` with PostgreSQL 16 and Keycloak 26.8.2 |
| No realm export inside the archive | Clean setup required manual realm recreation | Added sanitized import at `realm/iam-lab-realm.json` |
| Client secret and user password were embedded in the uploaded realm file | Credentials could leak through source control or screenshots | Removed them; generate the client secret and set user passwords locally |
| Only one user, so admin-role success could not be demonstrated | The role model had no positive admin test identity | Added Bob with reader + admin roles; kept Alice as reader |
| API audience was not explicitly mapped/validated | Issuer/signature checks alone do not bind a token to this API | Added audience mapper and mandatory `JWT_AUDIENCE` verification |
| Only a narrative described the JWT checks | Hard to audit or run tests | Added working RS256/JWKS middleware and automated policy tests |
| No smoke-test automation | Manual 200/403/401 verification was error-prone | Added `scripts/smoke-test.sh` |
| No written security boundary | The lab could be mistaken for a production setup | Added explicit dev-only and production-hardening notes |

## Important remaining limitations

- The supplied setup uses the OAuth 2.0 direct access/password grant for the original curl/Postman demonstration. It is retained for backward compatibility with the existing screenshots, not recommended for real applications. A proper next iteration is a separate Authorization Code + PKCE (S256) client and removal of direct access grants.
- The Keycloak service uses `start-dev` and HTTP. It is not a production deployment.
- The local test users are imported without passwords; an administrator must set unique lab-only passwords after import.
- The API currently authorizes using realm roles. Client roles, groups, fine-grained authorization and explicit least-privilege role-scope mappings are not implemented.
- Unit/API tests use an injected deterministic verifier to test route authorization. `npm run test:integration` is the separate live test for Keycloak token issuance and JWKS validation. The automated live script has not been executed in this environment because Docker is not installed here.
- Token revocation, logout, refresh-token lifecycle, secret rotation, signing-key rotation and disabled-user behavior have not been covered by automated integration tests.
- The realm JSON has been structurally validated as JSON, but a real Keycloak import could not be executed in this environment.

## Recommended evidence for a portfolio case study

Capture fresh screenshots from the rebuilt environment showing: imported realm and roles; Alice and Bob role assignments; client audience mapper; an access token with issuer, audience, expiry and role claims (mask the token); Alice resource access 200; Alice admin denial 403; Bob admin success 200; missing/invalid token 401; and successful `npm test` plus live smoke-test output. Mask usernames/emails where necessary and never show raw tokens, passwords or client secrets.
