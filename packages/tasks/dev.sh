#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
ENGINE="$(find "$ROOT/node_modules/.bun" -name 'libquery_engine-darwin-arm64.dylib.node' -path '*@prisma+client*' | head -n 1)"

if [[ -z "$ENGINE" ]]; then
  echo "Prisma query engine was not found. Run bun run db:generate." >&2
  exit 1
fi

export PRISMA_QUERY_ENGINE_LIBRARY="$ENGINE"
export STORAGE_DIR="$ROOT/storage"
exec bun --env-file="$ROOT/.env" trigger dev
