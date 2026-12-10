#!/bin/sh
set -eu
SCRIPT_DIR=$(CDPATH= cd "$(dirname "$0")" && pwd)
PORT=${PORT:-4173}
EXPECTED_KEY='SHA256:pG6qrBxubYfWa1Zadu/V0NUgjEDiBds/7e2xzte/QNM'
if ! command -v ssh >/dev/null 2>&1 || ! command -v ssh-keyscan >/dev/null 2>&1; then
  printf 'OpenSSH is required for the temporary HTTPS phone preview.\n' >&2
  read -r _
  exit 1
fi
KNOWN_HOSTS=$(mktemp)
cleanup(){ kill "${SERVER_PID:-0}" 2>/dev/null || true; rm -f "$KNOWN_HOSTS"; }
trap cleanup EXIT INT TERM
ssh-keyscan -T 8 -t ed25519 localhost.run > "$KNOWN_HOSTS" 2>/dev/null
ACTUAL_KEY=$(ssh-keygen -lf "$KNOWN_HOSTS" | awk '{print $2}')
if [ "$ACTUAL_KEY" != "$EXPECTED_KEY" ]; then
  printf 'The tunnel provider host key did not match its published fingerprint. Stopping safely.\n' >&2
  exit 1
fi
python3 -m http.server "$PORT" --directory "$SCRIPT_DIR" --bind 127.0.0.1 &
SERVER_PID=$!
sleep 1
printf '\nStarting Tempo and its temporary HTTPS phone link…\n'
printf 'Open the https:// URL printed below on your phone.\n'
printf 'Keep this Terminal window open while testing; press Control+C to close the link.\n\n'
ssh -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$KNOWN_HOSTS" -R "80:localhost:$PORT" nokey@localhost.run
