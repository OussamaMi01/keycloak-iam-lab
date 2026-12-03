# Evidence screenshots — placeholders only

The PNGs currently in this folder are **placeholder images**, not authentic screenshots of a running Keycloak/API environment. They must not be presented as proof that the updated archive was executed. Replace them with fresh captures after you run the project.

| Filename | Evidence to capture after running the lab |
|---|---|
| `01-realm-and-clients.png` | Keycloak Admin Console showing realm `iam-lab` and `api-client` |
| `02-realm-roles.png` | Realm roles `api-reader` and `api-admin` |
| `03-client-settings.png` | Client settings; do not expose the Credentials tab/secret |
| `04-user-alice.png` | Alice's enabled account (hide personal details) |
| `05-user-role-mapping.png` | Alice mapped to `api-reader`; Bob mapped to reader + admin |
| `06-token-request.png` | Token request with credential fields and returned token fully hidden |
| `07-jwt-claims.png` | Locally decoded claims showing `iss`, `aud`, `exp` and roles; redact `sub`, username and token |
| `08-api-200.png` | Alice `GET /api/v1/resources` → 200 |
| `09-api-403.png` | Alice `GET /api/v1/admin/policies` → 403 |
| `10-api-401.png` | Request without a bearer token → 401 |
| `11-troubleshoot-jwks.png` | Optional JWKS troubleshooting evidence with sensitive values hidden |

Before publishing any screenshot, inspect it for secrets, bearer tokens, usernames, email addresses, local IPs and hostnames that you do not want to disclose. Never screenshot a raw JWT or client secret.
