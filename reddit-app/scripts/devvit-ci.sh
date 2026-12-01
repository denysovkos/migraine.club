#!/usr/bin/env bash
# Runs the Devvit CLI on CI and fails when it didn't really succeed.
#
# The CLI can stop at a prompt (e.g. "press enter to open" when Reddit refuses
# a publish) or report "Error: ..." and still exit 0. Stdin is /dev/null, or
# the file in DEVVIT_STDIN_FILE (to answer `devvit settings set` prompts).
# Lines mentioning the token are never printed.
#
# Usage: scripts/devvit-ci.sh <devvit args...>
set -uo pipefail

stdin=${DEVVIT_STDIN_FILE:-/dev/null}
out=$(npx devvit "$@" < "$stdin" 2>&1)
status=$?
# The settings prompt echoes the value back; keep the log readable.
printf '%s\n' "$out" | grep -vi token | grep -v 'Enter the value you would like'
if [ $status -ne 0 ] || printf '%s\n' "$out" | grep -qiE 'press enter|run devvit publish again|must have|Error:'; then
  echo "::error::devvit $1 did not finish. The reason is in the output above."
  exit 1
fi
