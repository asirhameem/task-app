#!/usr/bin/env bash
set -euo pipefail
BASE="${1:-http://localhost}"
BODY=/tmp/smoke.body

# check <name> <expected-status> <curl args...>
check() {
  local name=$1 want=$2; shift 2
  local got
  got=$(curl -s -o "$BODY" -w '%{http_code}' "$@" 2>/dev/null) || got=000
  if [ "$got" != "$want" ]; then echo "FAIL: $name (status $got, want $want)"; exit 1; fi
}
has()  { grep -q -- "$1" "$BODY" || { echo "FAIL: $CUR (body missing $1)"; exit 1; }; }
hasnt(){ ! grep -q -- "$1" "$BODY" || { echo "FAIL: $CUR (body has $1)"; exit 1; }; }
J=(-H 'Content-Type: application/json')

CUR=health;               check "$CUR" 200 "$BASE/api/health"; has '"status":"ok"'
CUR="spa root";           check "$CUR" 200 "$BASE/"; has '<div id="root"'
CUR="spa deep link";      check "$CUR" 200 "$BASE/some/client/route"; has '<div id="root"'
CUR="api unknown 404 json"; check "$CUR" 404 "$BASE/api/nope"; has '"error"'; hasnt '<html'
CUR=create;               check "$CUR" 201 "${J[@]}" -X POST -d '{"title":"smoke"}' "$BASE/api/tasks"
ID=$(sed -n 's/.*"id":\([0-9]*\).*/\1/p' "$BODY")
[ -n "$ID" ] || { echo "FAIL: create (no id)"; exit 1; }
CUR="create blank";       check "$CUR" 400 "${J[@]}" -X POST -d '{"title":"   "}' "$BASE/api/tasks"
CUR=list;                 check "$CUR" 200 "$BASE/api/tasks"; has '"title":"smoke"'
CUR=update;               check "$CUR" 200 "${J[@]}" -X PUT -d '{"done":true}' "$BASE/api/tasks/$ID"; has '"done":true'
CUR=delete;               check "$CUR" 204 -X DELETE "$BASE/api/tasks/$ID"
CUR="get deleted";        check "$CUR" 404 "$BASE/api/tasks/$ID"
echo "SMOKE OK"
