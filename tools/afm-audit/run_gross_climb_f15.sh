#!/usr/bin/env bash
# Re-import Flaps 15 approach gross climb gradient (ON/OFF) from the AFM PDFs.
# Usage: run_gross_climb_f15.sh PDF_DIR [MAX_ALTITUDE]
set -euo pipefail
DIR=${1:?PDF directory}
MAXALT=${2:-6000}
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
PY="$ROOT/.venv/bin/python"
WORK="$ROOT/tools/afm-audit/out"
mkdir -p "$WORK"
RUN=$(mktemp -d "$WORK/gross-climb-f15.XXXXXXXX")
echo "Candidates and review files: $RUN"

for f in on off; do
  NAME="gross-climb-gradient-flaps15-$f.js"
  OUT="$RUN/$NAME"
  CONST="approachGrossClimbGradient_flaps15_anti_ice_$f"
  PROFILE="$ROOT/tools/afm-audit/profiles/gross-climb-gradient-f15-$f.json"
  status=0
  "$PY" "$ROOT/tools/afm-audit/read_gradient.py" "$DIR/app_gross_climb_grad_f15_antiice_$f.pdf" "$OUT" \
    --profile "$PROFILE" --const "$CONST" --max-altitude "$MAXALT" \
    --corrections "$ROOT/tools/afm-audit/review/gross-climb-f15-$f-gap-corrections.json" || status=$?
  if [ "$status" -eq 2 ] || { [ -f "$OUT.todo" ] && [ -s "$OUT.todo" ]; }; then
    echo "OCR review required: $OUT.todo; candidate retained at $OUT" >&2
    exit 1
  fi
  if [ "$status" -ne 0 ] || [ ! -f "$OUT.todo" ]; then
    echo "Reader failed or review sidecar missing: $OUT (status $status)" >&2
    exit 1
  fi
  node --check "$OUT"
  node "$ROOT/tools/afm-audit/check-gradient-complete.js" "$OUT" "$CONST" "$PROFILE" "$MAXALT"
  node "$ROOT/tools/afm-audit/check-gradient-monotonic.js" "$OUT" "$CONST" | tail -3
done

# Stage both outputs before replacing either target. Restore the first if the
# second replacement fails; backups remain in the work directory for recovery.
TARGET="$ROOT/data/c56x"
promoting=0
cleanup() {
  if [ "$promoting" -eq 1 ]; then
    cp "$RUN/gross-climb-gradient-flaps15-on.js.original" "$TARGET/.gross-climb-gradient-flaps15-on.js.$$.tmp"
    mv -f "$TARGET/.gross-climb-gradient-flaps15-on.js.$$.tmp" "$TARGET/gross-climb-gradient-flaps15-on.js"
  fi
  rm -f "$TARGET/.gross-climb-gradient-flaps15-on.js.$$.tmp" "$TARGET/.gross-climb-gradient-flaps15-off.js.$$.tmp"
}
trap cleanup EXIT
for f in on off; do
  NAME="gross-climb-gradient-flaps15-$f.js"
  cp "$TARGET/$NAME" "$RUN/$NAME.original"
  cp "$RUN/$NAME" "$TARGET/.$NAME.$$.tmp"
done
promoting=1
mv -f "$TARGET/.gross-climb-gradient-flaps15-on.js.$$.tmp" "$TARGET/gross-climb-gradient-flaps15-on.js"
if ! mv -f "$TARGET/.gross-climb-gradient-flaps15-off.js.$$.tmp" "$TARGET/gross-climb-gradient-flaps15-off.js"; then
  echo "Promotion failed; restoring ON. Backups: $RUN" >&2
  exit 1
fi
promoting=0
echo "Both candidates promoted. Visual verification against the approved AFM remains required."
