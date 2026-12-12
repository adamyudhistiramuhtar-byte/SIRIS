#!/usr/bin/env bash
# Preflight staging SIRIS. Tidak mencetak nilai environment atau kredensial.
set -euo pipefail

fail=0

need_cmd() {
  if command -v "$1" >/dev/null 2>&1; then
    echo "OK_COMMAND $1"
  else
    echo "MISSING_COMMAND $1"
    fail=1
  fi
}

need_env() {
  if [ -n "${!1:-}" ]; then
    echo "OK_ENV $1"
  else
    echo "MISSING_ENV $1"
    fail=1
  fi
}

need_cmd node
need_cmd npm
need_cmd psql

if node -e 'const v=process.versions.node.split(".").map(Number); process.exit(v[0]>=20?0:1)'; then
  echo "OK_NODE_VERSION"
else
  echo "UNSUPPORTED_NODE_VERSION"
  fail=1
fi

need_env DATABASE_URL
need_env DATABASE_MIGRATION_URL
need_env ALLOWED_ORIGIN

if [ "${NODE_ENV:-}" = "production" ]; then
  echo "OK_NODE_ENV production"
else
  echo "WARN_NODE_ENV ${NODE_ENV:-unset}"
fi

case "${ALLOWED_ORIGIN:-}" in
  *'*'*) echo "INVALID_ALLOWED_ORIGIN_WILDCARD"; fail=1 ;;
  *) echo "OK_ALLOWED_ORIGIN_FORMAT" ;;
esac

if [ -n "${DATABASE_URL:-}" ] && [ "${DATABASE_URL:-}" = "${DATABASE_MIGRATION_URL:-}" ]; then
  echo "WARN_RUNTIME_EQUALS_MIGRATION_URL"
fi

if [ "$fail" -eq 0 ]; then
  echo "PREFLIGHT_RESULT=PASS"
else
  echo "PREFLIGHT_RESULT=FAIL"
fi
exit "$fail"
