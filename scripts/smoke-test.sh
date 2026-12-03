#!/usr/bin/env bash
set -euo pipefail

: "${OIDC_ISSUER:?Set OIDC_ISSUER, for example http://localhost:8080/realms/iam-lab}"
: "${CLIENT_ID:=api-client}"
: "${CLIENT_SECRET:?Set CLIENT_SECRET from the Keycloak client credentials page}"
: "${ALICE_PASSWORD:?Set ALICE_PASSWORD after setting Alice's password in Keycloak}"
: "${BOB_PASSWORD:?Set BOB_PASSWORD after setting Bob's password in Keycloak}"
: "${API_BASE_URL:=http://127.0.0.1:3000}"

fetch_token() {
  local username="$1" password="$2" response token
  response=$(curl --fail-with-body --silent --show-error \
    -u "${CLIENT_ID}:${CLIENT_SECRET}" \
    -H 'Content-Type: application/x-www-form-urlencoded' \
    --data-urlencode 'grant_type=password' \
    --data-urlencode "username=${username}" \
    --data-urlencode "password=${password}" \
    "${OIDC_ISSUER%/}/protocol/openid-connect/token")
  token=$(printf '%s' "$response" | jq -er '.access_token')
  printf '%s' "$token"
}

assert_status() {
  local expected="$1"; shift
  local actual
  actual=$(curl --silent --output /dev/null --write-out '%{http_code}' "$@")
  if [[ "$actual" != "$expected" ]]; then
    printf 'Expected HTTP %s, received %s\n' "$expected" "$actual" >&2
    exit 1
  fi
  printf 'PASS HTTP %s\n' "$expected"
}

alice_token=$(fetch_token alice "$ALICE_PASSWORD")
bob_token=$(fetch_token bob "$BOB_PASSWORD")

assert_status 200 -H "Authorization: Bearer ${alice_token}" "${API_BASE_URL}/api/v1/resources"
assert_status 403 -H "Authorization: Bearer ${alice_token}" "${API_BASE_URL}/api/v1/admin/policies"
assert_status 200 -H "Authorization: Bearer ${bob_token}" "${API_BASE_URL}/api/v1/admin/policies"
assert_status 401 "${API_BASE_URL}/api/v1/resources"

unset alice_token bob_token
printf 'All live Keycloak/API smoke tests passed.\n'
