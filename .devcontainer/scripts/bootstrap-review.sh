#!/usr/bin/env bash
set -euo pipefail

export PATH="/home/linuxbrew/.linuxbrew/bin:/usr/local/bin:/usr/bin:/bin:${PATH}"
# Homebrew now prompts before installing multiple dependencies; force non-interactive.
export NONINTERACTIVE=1
export HOMEBREW_NO_AUTO_UPDATE=1

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

# A fresh cached image already has the tools. Leave per-user configuration
# and verification to postStart, which also runs on subsequent starts.
if [[ -x /opt/jatt/codex/bin/codex && -x /opt/jatt/claude ]]; then
  managed="${CODEX_HOME:-$HOME/.codex}/packages/standalone/current"
  mkdir -p "${managed%/*}" "$HOME/.local/bin"
  [[ -e $managed || -L $managed ]] || ln -s /opt/jatt/codex "$managed"
  [[ -e $HOME/.local/bin/codex || -L $HOME/.local/bin/codex ]] || ln -s "$managed/bin/codex" "$HOME/.local/bin/codex"
  [[ -e $HOME/.local/bin/claude || -L $HOME/.local/bin/claude ]] || ln -s /opt/jatt/claude "$HOME/.local/bin/claude"
  if [[ ${1:-} != --repair && -x $HOME/.local/bin/codex && -x $HOME/.local/bin/claude ]] &&
     type -P gh yq python3 >/dev/null; then
    echo "Using prebuilt JATT tools"
    exit 0
  fi
fi

run_script() {
	local script_name="$1"

	echo "==> Running ${script_name}"
	/bin/bash "${SCRIPT_DIR}/${script_name}"
}

# Invoke child scripts through Bash instead of relying on executable bits. This
# also works when the workspace was checked out with scripts tracked as 0644.
run_script prepare-vscode-extensions.sh
run_script install-review-tools.sh
run_script install-claude-code.sh
run_script setup-provider-plugins.sh || echo 'WARNING: Provider plugin setup failed. Rerun .devcontainer/scripts/setup-provider-plugins.sh to repair.' >&2
run_script stage-josh-room.sh
run_script stage-work-jatt-extension.sh
run_script stage-automation-vscode.sh
python3 "${SCRIPT_DIR}/stage-headroom-extension.py"

# Keep proxy authentication separate from each client's OpenAI login.
run_script configure-headroom.sh
run_script configure-github-git.sh
run_script check-review-runtime.sh
