#!/usr/bin/env bash
set -euo pipefail

TARGET_REF="${1:-}"
SERVICES_ARG="${2:-all}"
REPO_DIR="${MESEID_PROD_DIR:-/opt/meseid-prod}"

if [ -z "${TARGET_REF}" ]; then
  echo "Usage: rollback-release.sh <git-tag-or-sha> [services]"
  exit 1
fi

cd "${REPO_DIR}"
echo "==> [Rollback] Fetching tags & resolving ${TARGET_REF}..."
git fetch --prune --tags origin
TARGET_SHA="$(git rev-parse "${TARGET_REF}")"
SHORT_SHA="${TARGET_SHA:0:7}"

git checkout --force "${TARGET_SHA}"

EXACT_TAG="$(git describe --tags --exact-match "${TARGET_SHA}" 2>/dev/null || echo "")"
BASE_VER="$(cat "${REPO_DIR}/VERSION" 2>/dev/null | tr -d '\r\n' || echo "v1.1.0")"
if [ -n "${EXACT_TAG}" ]; then
  APP_VERSION="${EXACT_TAG}"
else
  APP_VERSION="${BASE_VER}-${SHORT_SHA}"
fi
export APP_VERSION
export APP_COMMIT_SHA="${SHORT_SHA}"

if [ "${SERVICES_ARG}" = "all" ]; then
  SERVICES=(api web bot)
else
  read -r -a SERVICES <<< "${SERVICES_ARG}"
fi

echo "==> [Rollback] Restoring services (${SERVICES[*]}) to ${APP_VERSION} (${APP_COMMIT_SHA})..."
NEED_BUILD=0
for SVC in "${SERVICES[@]}"; do
  if ! docker image inspect "meseid-prod-${SVC}:${APP_VERSION}" >/dev/null 2>&1; then
    NEED_BUILD=1
  fi
done

if [ "${NEED_BUILD}" -eq 0 ]; then
  echo "    Cached versioned Docker images found — instant rollback without rebuild!"
  docker compose up -d --no-build --no-deps "${SERVICES[@]}"
else
  echo "    Building images for ${APP_VERSION}..."
  docker compose up -d --build --no-deps "${SERVICES[@]}"
fi

echo "==> [Rollback] Verifying healthcheck..."
for i in $(seq 1 30); do
  BODY="$(curl -fsS --max-time 3 http://127.0.0.1:3000/api/health 2>/dev/null || true)"
  if echo "${BODY}" | grep -q '"status":"ok"'; then
    echo "    Rollback Health OK: ${BODY}"
    echo "${TARGET_SHA}" > "${REPO_DIR}/.last_good_release"
    exit 0
  fi
  sleep 2
done

echo "!! Rollback healthcheck failed."
exit 1
