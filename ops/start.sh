#!/bin/bash
set -euo pipefail
if [[ "${1:-}" != web ]]; then
  tsx packages/db/migrate.ts
  tsx packages/contracts/init.ts
  for entry in api/server engine/service worker/relay worker/settle realtime/project realtime/server; do
    tsx "apps/$entry.ts" &
  done
fi
next start apps/web --hostname 0.0.0.0 &
trap 'kill $(jobs -p) 2>/dev/null || true' EXIT
wait -n
exit 1
