#!/usr/bin/env bash
set -euo pipefail

TARGET_REF="${1:-origin/main}"
SERVICES_ARG="${2:-auto}"
REPO_DIR="${MESEID_PROD_DIR:-/opt/meseid-prod}"
BACKUP_DIR="${MESEID_BACKUP_DIR:-/opt/meseid-backups}"
LAST_GOOD_FILE="${REPO_DIR}/.last_good_release"

cd "${REPO_DIR}"
mkdir -p "${BACKUP_DIR}"

PREV_SHA="$(git rev-parse HEAD 2>/dev/null || echo "")"
PREV_VERSION="$(cat "${REPO_DIR}/VERSION" 2>/dev/null | tr -d '\r\n' || echo "unknown")"

echo "==> [1/6] Fetching latest refs & tags from GitHub..."
git fetch --prune --tags origin

TARGET_SHA="$(git rev-parse "${TARGET_REF}")"
SHORT_SHA="${TARGET_SHA:0:7}"

if [ -n "${PREV_SHA}" ] && [ "${PREV_SHA}" != "${TARGET_SHA}" ]; then
  echo "${PREV_SHA}" > "${LAST_GOOD_FILE}"
fi

echo "==> [2/6] Creating pre-deploy PostgreSQL backup..."
if docker ps --format '{{.Names}}' | grep -q '^meseid-prod-postgres-1$'; then
  # Load POSTGRES_USER & POSTGRES_DB safely from .env
  PG_USER="$(grep -E '^POSTGRES_USER=' .env | head -n1 | cut -d= -f2- | tr -d '\r\"'\''')"
  PG_DB="$(grep -E '^POSTGRES_DB=' .env | head -n1 | cut -d= -f2- | tr -d '\r\"'\''')"
  PG_USER="${PG_USER:-meseid}"
  PG_DB="${PG_DB:-meseid}"
  STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
  BACKUP_FILE="${BACKUP_DIR}/pre-deploy-${PREV_VERSION}-${STAMP}.sql.gz"
  docker exec meseid-prod-postgres-1 pg_dump -U "${PG_USER}" -d "${PG_DB}" | gzip > "${BACKUP_FILE}"
  echo "    Backup saved: ${BACKUP_FILE}"
  # Keep only 10 latest backups
  ls -1t "${BACKUP_DIR}"/pre-deploy-*.sql.gz 2>/dev/null | tail -n +11 | xargs -r rm -f
else
  echo "    [WARN] Postgres container not running; skipping pre-deploy dump."
fi

echo "==> [3/6] Checking out ${TARGET_REF} (${SHORT_SHA})..."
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

echo "==> [4/6] Determining services to rebuild (mode=${SERVICES_ARG})..."
SERVICES_TO_DEPLOY=()
if [ "${SERVICES_ARG}" = "all" ] || [ -z "${PREV_SHA}" ] || [ "${PREV_SHA}" = "${TARGET_SHA}" ]; then
  SERVICES_TO_DEPLOY=(api web bot)
elif [ "${SERVICES_ARG}" = "auto" ]; then
  CHANGED="$(git diff --name-only "${PREV_SHA}" "${TARGET_SHA}" || true)"
  if echo "${CHANGED}" | grep -qE '^docker-compose\.yml$'; then
    SERVICES_TO_DEPLOY=(api web bot)
  else
    if echo "${CHANGED}" | grep -qE '^(apps/api/|VERSION$)'; then
      SERVICES_TO_DEPLOY+=(api)
    fi
    if echo "${CHANGED}" | grep -qE '^(apps/web/|VERSION$)'; then
      SERVICES_TO_DEPLOY+=(web)
    fi
    if echo "${CHANGED}" | grep -qE '^apps/bot/'; then
      SERVICES_TO_DEPLOY+=(bot)
    fi
  fi
  if [ "${#SERVICES_TO_DEPLOY[@]}" -eq 0 ]; then
    echo "    No app code changed (docs/CI only). Refreshing api & web metadata only."
    SERVICES_TO_DEPLOY=(api web)
  fi
else
  read -r -a SERVICES_TO_DEPLOY <<< "${SERVICES_ARG}"
fi

echo "    Deploying services: ${SERVICES_TO_DEPLOY[*]} | APP_VERSION=${APP_VERSION} | COMMIT=${APP_COMMIT_SHA}"

echo "==> [5/6] Building and starting services..."
docker compose up -d --build --no-deps "${SERVICES_TO_DEPLOY[@]}"

echo "==> [6/6] Verifying live healthcheck..."
API_OK=0
for i in $(seq 1 30); do
  BODY="$(curl -fsS --max-time 3 http://127.0.0.1:3000/api/health 2>/dev/null || true)"
  if echo "${BODY}" | grep -q '"status":"ok"'; then
    if printf '%s\n' "${SERVICES_TO_DEPLOY[@]}" | grep -qx 'api'; then
      if echo "${BODY}" | grep -q "\"commit\":\"${APP_COMMIT_SHA}\""; then
        API_OK=1
        echo "    Health OK: ${BODY}"
        break
      fi
    else
      API_OK=1
      echo "    Health OK: ${BODY}"
      break
    fi
  fi
  sleep 2
done

if [ "${API_OK}" -ne 1 ]; then
  echo "!! Healthcheck FAILED for ${APP_VERSION} (${APP_COMMIT_SHA})!"
  if [ -f "${LAST_GOOD_FILE}" ]; then
    FALLBACK_SHA="$(cat "${LAST_GOOD_FILE}")"
    echo "!! Triggering automatic rollback to ${FALLBACK_SHA}..."
    bash "${REPO_DIR}/scripts/deploy/rollback-release.sh" "${FALLBACK_SHA}" "all" || true
  fi
  exit 1
fi

echo "${TARGET_SHA}" > "${LAST_GOOD_FILE}"

# Prune older versioned images beyond 5 most recent per service
for IMG in meseid-prod-api meseid-prod-web meseid-prod-bot; do
  OLD_TAGS="$(docker images "${IMG}" --format '{{.Tag}}' | grep -v '^latest$' | grep -v "^${APP_VERSION}$" | tail -n +6 || true)"
  if [ -n "${OLD_TAGS}" ]; then
    while read -r OLD_TAG; do
      [ -n "${OLD_TAG}" ] && docker rmi "${IMG}:${OLD_TAG}" 2>/dev/null || true
    done <<< "${OLD_TAGS}"
  fi
done

echo "==> Deploy SUCCESS: ${APP_VERSION} (${APP_COMMIT_SHA})"
