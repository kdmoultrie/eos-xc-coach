#!/usr/bin/env bash
# Runs the CTP-009 technical gates from the application root and records logs.
# Usage: tooling/gates.sh <evidenceDir>
set -u
cd "$(dirname "$0")/.."
EV="${1:-evidence}"
mkdir -p "$EV"
export NEXT_TELEMETRY_DISABLED=1
status=0
run() {
  local name="$1"; shift
  "$@" >"$EV/$name.log" 2>&1
  local rc=$?
  echo "$name exit=$rc" | tee -a "$EV/gates.txt"
  [ $rc -ne 0 ] && status=1
}
: >"$EV/gates.txt"
{ echo "node $(node -v) npm $(npm -v) $(uname -sm) $(date -u +%FT%TZ)"; git rev-parse --short HEAD 2>/dev/null; } >>"$EV/gates.txt"
run 01-npm-ci npm ci --no-audit --no-fund
run 02-typecheck npm run typecheck
run 03-source-check node tests/source-check.cjs
[ -d tests/unit ] && run 04-unit node --test "tests/unit/*.test.cjs"
[ -x tooling/node_modules/.bin/eslint ] && run 05-lint tooling/node_modules/.bin/eslint -c tooling/eslint.config.mjs app components lib
[ -x tooling/node_modules/.bin/prettier ] && run 05-format tooling/node_modules/.bin/prettier --config .prettierrc.json --check "app/**/*.{ts,tsx,css}" "components/**/*.{ts,tsx}" "lib/**/*.ts"
run 06-build npm run build
run 07-audit npm audit --omit=dev
exit $status
