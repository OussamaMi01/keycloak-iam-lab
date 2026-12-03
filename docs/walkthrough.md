# Walkthrough — Keycloak IAM and Express API

## 1. Start the identity provider

Copy `config/.env.example` to `.env`, replace all sample values, then start the services:

```bash
docker compose up -d
docker compose ps
```

Keycloak is published only on `127.0.0.1:8080`; PostgreSQL is published only on `127.0.0.1:5432`. The realm import file is mounted read-only and imported on the first startup. If you have already initialized the database, changing the import JSON does not automatically overwrite the existing realm. Use the Keycloak Admin Console for updates or deliberately reset the local database volume (this deletes local lab data):

```bash
docker compose down -v
docker compose up -d
```

## 2. Verify the realm configuration

Select realm `iam-lab`. It should contain:

- Realm roles `api-reader` and `api-admin`.
- Confidential OIDC client `api-client`.
- Brute-force protection enabled and self-registration disabled.
- Five-minute access-token lifespan.
- An access-token role mapper for `realm_access.roles`.
- An audience mapper that adds `api-client` to `aud`.




## 3. Set lab users and client credentials

The realm import creates two users without passwords:

| User | Realm roles | Expected permissions |
|---|---|---|
| `alice` | `api-reader` | Read resources; cannot read admin policies |
| `bob` | `api-reader`, `api-admin` | Read resources and admin policies |

In **Users → alice/bob → Credentials**, set local test passwords. Do not use a real account password. Verify each user's role mapping in the Role mapping tab.



In **Clients → api-client → Credentials**, generate or copy the client secret and store it in your local `.env` as `CLIENT_SECRET`. No client secret or user password is committed in the repository.

## 4. Start and test the API

```bash
npm install
npm test
npm start
```

The public health check should respond:

```bash
curl -i http://127.0.0.1:3000/health
```

The API is deliberately started on the host. Keep `OIDC_ISSUER` exactly equal to the issuer shown in the token's `iss` claim, normally `http://localhost:8080/realms/iam-lab` for this local Compose setup.

## 5. Obtain an access token for the original demo

This lab keeps the password grant enabled only for reproducing the original manual test. It is a legacy flow and must not be used by production applications. The client secret is supplied using HTTP Basic authentication rather than being placed in the form body:

```bash
set -a
source .env
set +a

ALICE_TOKEN=$(curl --fail-with-body --silent --show-error \
  -u "${CLIENT_ID}:${CLIENT_SECRET}" \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  --data-urlencode 'grant_type=password' \
  --data-urlencode 'username=alice' \
  --data-urlencode "password=${ALICE_PASSWORD}" \
  "${OIDC_ISSUER%/}/protocol/openid-connect/token" | jq -er '.access_token')
```

Do not paste access tokens into GitHub, screenshots, chat or shell history. Decode claims only locally for inspection; decoding is not signature verification.



Expected access-token claims include an issuer (`iss`), audience (`aud` containing `api-client`), expiry (`exp`) and realm roles (`realm_access.roles`).

## 6. Test the authorization rules

```bash
# Alice: reader role -> 200
curl -i -H "Authorization: Bearer ${ALICE_TOKEN}" \
  http://127.0.0.1:3000/api/v1/resources

# Alice: no admin role -> 403
curl -i -H "Authorization: Bearer ${ALICE_TOKEN}" \
  http://127.0.0.1:3000/api/v1/admin/policies

# No token -> 401
curl -i http://127.0.0.1:3000/api/v1/resources
```

For the Bob admin check, obtain `BOB_TOKEN` using the same request with username `bob` and `BOB_PASSWORD`, then call `/api/v1/admin/policies`; it should return 200.

The project also includes a single command to execute the live checks after setting the environment variables:

```bash
npm run test:integration
```




## 7. What the API validates

The Express authentication middleware:

1. Requires a syntactically valid `Authorization: Bearer <token>` header.
2. Fetches the realm's signing keys from `.../protocol/openid-connect/certs`.
3. Verifies the JWT signature using RS256 only.
4. Checks the exact issuer, required API audience and expiry (with five seconds of clock tolerance).
5. Extracts `realm_access.roles` only after successful verification.
6. Enforces route-specific roles: 401 means authentication failed; 403 means the identity was authenticated but is not authorized.

## 8. Troubleshooting

| Symptom | Likely cause | What to check |
|---|---|---|
| Realm not visible | Import did not run or database volume already existed | Inspect `docker compose logs keycloak`; reset the local volume only when you are willing to delete local data |
| `invalid_grant` | Wrong user password, disabled user, or required action | Reset the lab user's password in the Admin Console; review user status |
| `unauthorized_client` | Direct access grant disabled or wrong client authentication | Verify `api-client` is enabled and direct access grants are enabled for this lab-only flow |
| API returns 401 | Wrong issuer/audience, expired token, JWKS unreachable, invalid signature | Compare `OIDC_ISSUER` to token `iss`; inspect `aud`; request a fresh token; check Keycloak availability |
| API returns 403 | Token is valid but lacks the required role | Check realm role mapping and `realm_access.roles` in the access token |
| `aud` does not include `api-client` | Audience mapper missing or not attached to the client | Check `api-client-audience` under the client's dedicated mappers/protocol mappers |
| `docker compose` rejects missing variables | `.env` missing or sample values not replaced | Copy `config/.env.example` to `.env`; fill all mandatory passwords |


## 9. Reset and clean up

Stop services but keep the database:

```bash
docker compose down
```

Delete the local database volume and all imported lab data:

```bash
docker compose down -v
```

Only use the second command when you intentionally want a clean lab reset.
