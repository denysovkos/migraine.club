#!/usr/bin/env bash
# Keeps the Devvit login alive on CI without anyone re-running `devvit login`.
#
#   scripts/devvit-login.sh restore   (start of a job)
#     Writes the DEVVIT_AUTH_TOKEN secret into ~/.devvit/token, where the
#     Devvit CLI reads it and, when the access token has expired, refreshes it
#     in place (the refresh can also replace the refresh token itself).
#
#   scripts/devvit-login.sh save      (end of a job, also after failures)
#     If the CLI refreshed the token, writes it back into the
#     DEVVIT_AUTH_TOKEN repository secret, so the next run starts from the
#     newest token. That needs GH_TOKEN: a fine-grained access token with
#     "Secrets: Read and write" on this repository, stored as the
#     DEVVIT_SECRET_WRITER secret. GitHub's own workflow token can't write
#     secrets.
#
# Neither command ever prints the token.
set -euo pipefail

file="$HOME/.devvit/token"
mark="${RUNNER_TEMP:-/tmp}/devvit-token.sha256"

case "${1:-}" in
  restore)
    if [ -z "${DEVVIT_AUTH_TOKEN:-}" ]; then
      echo "::error::Add the DEVVIT_AUTH_TOKEN repository secret (contents of ~/.devvit/token after 'npx devvit login')."
      exit 1
    fi
    umask 077
    mkdir -p "$(dirname "$file")"
    printf '%s' "$DEVVIT_AUTH_TOKEN" > "$file"
    shasum -a 256 "$file" | cut -d' ' -f1 > "$mark"
    echo "Devvit login restored."
    ;;
  save)
    if [ ! -s "$file" ] || [ ! -f "$mark" ]; then
      echo "No Devvit login to save."
      exit 0
    fi
    if [ "$(shasum -a 256 "$file" | cut -d' ' -f1)" = "$(cat "$mark")" ]; then
      echo "Devvit login unchanged; nothing to save."
      exit 0
    fi
    if ! node -e 'const t=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")); JSON.parse(Buffer.from(t.token,"base64").toString()).refreshToken || process.exit(1)' "$file" 2>/dev/null; then
      echo "::error::The refreshed Devvit login has no refresh token; not saving it."
      exit 1
    fi
    if [ -z "${GH_TOKEN:-}" ]; then
      echo "::warning::The Devvit login was refreshed but can't be saved: add the DEVVIT_SECRET_WRITER secret (a fine-grained token with Secrets: Read and write on this repository). Until then the stored login may stop working."
      exit 0
    fi
    gh secret set DEVVIT_AUTH_TOKEN --repo "$GITHUB_REPOSITORY" < "$file"
    echo "Refreshed Devvit login saved to the DEVVIT_AUTH_TOKEN secret."
    ;;
  *)
    echo "usage: $0 restore|save" >&2
    exit 2
    ;;
esac
