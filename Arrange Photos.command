#!/bin/bash
# Double-click in Finder to arrange the photographs on the Photography table.
cd "$(dirname "$0")" || exit 1
# Finder starts this with a short PATH.
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

stop() {
  echo
  echo "$1"
  read -r -p "Press Return to close." _
  exit 1
}

command -v node >/dev/null || stop "Node.js is not installed. Ask Claudia to install it."
if [ ! -d node_modules/vite ]; then
  echo "Setting up. This happens once."
  npm ci || stop "Setup did not finish. Ask Claudia to look at it."
fi

node arrange/server.mjs &
server=$!
# Closing this window stops the server.
trap 'kill "$server" 2>/dev/null; wait "$server"; exit 0' HUP INT TERM
wait "$server" || stop "Arrange mode stopped. Ask Claudia to look at the message above."
