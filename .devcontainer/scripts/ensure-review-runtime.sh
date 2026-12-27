#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

/bin/bash "${SCRIPT_DIR}/ensure-systemd-user-manager.sh"
# Before the check, so it reports whether git can reach github.com.
/bin/bash "${SCRIPT_DIR}/configure-github-git.sh"

if /bin/bash "${SCRIPT_DIR}/check-review-runtime.sh"; then
  /bin/bash "${SCRIPT_DIR}/configure-headroom.sh"
  /bin/bash "${SCRIPT_DIR}/install-claude-code.sh"
  /bin/bash "${SCRIPT_DIR}/setup-provider-plugins.sh" ||
    echo 'WARNING: Provider plugin setup failed. Rerun .devcontainer/scripts/setup-provider-plugins.sh to repair.' >&2
  /bin/bash "${SCRIPT_DIR}/prepare-vscode-extensions.sh"
  /bin/bash "${SCRIPT_DIR}/stage-josh-room.sh"
  /bin/bash "${SCRIPT_DIR}/stage-work-jatt-extension.sh"
  /bin/bash "${SCRIPT_DIR}/stage-automation-vscode.sh"
  python3 "${SCRIPT_DIR}/stage-headroom-extension.py"
  echo 'Workspace runtime is ready.'
  exit 0
else
  check_status="$?"
fi

if [ "${check_status}" -eq 2 ]; then
  echo 'Required devcontainer environment is missing; refusing to bootstrap.' >&2
  exit "${check_status}"
fi

echo 'Workspace runtime is incomplete; running bootstrap.'
/bin/bash "${SCRIPT_DIR}/bootstrap-review.sh" --repair
/bin/bash "${SCRIPT_DIR}/check-review-runtime.sh"
