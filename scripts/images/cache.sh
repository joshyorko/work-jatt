#!/usr/bin/env bash
set -euo pipefail

# jatt_images.py supplies the guest runtime and three validated role/source/ID triples.
[[ $# == 10 ]]
case "$1" in
  docker) engine=docker ;;
  /usr/local/bin/devsy-podman) engine=podman ;;
  *) exit 1 ;;
esac
shift

check_anonymous() {
  test ! -e /root/.docker/config.json
  test ! -e /root/.config/containers/auth.json
  test ! -e /run/containers/0/auth.json
}
check_anonymous

# Podman can report a bare config ID. Docker's containerd store can report the index ID.
inspect_image() {
  local ref=$1 info id size
  info=$("$engine" image inspect --format '{{.Id}} {{.Size}}' "$ref") || return 1
  read -r id size <<< "$info"
  [[ $size =~ ^[1-9][0-9]*$ ]] || return 1
  printf 'sha256:%s %s\n' "${id#sha256:}" "$size"
}

while (($#)); do
  role=$1 source=$2 config=$3
  shift 3
  image=localhost/jatt-$role:v1
  echo "Caching $source as $image"
  "$engine" pull --platform linux/amd64 "$source"
  pulled=$(inspect_image "$source")
  id=${pulled%% *}
  if [[ $id != "$config" && ! ( $engine == docker && $id == "${source##*@}" ) ]]; then
    echo "Unexpected image ID for $source: $id" >&2
    exit 1
  fi
  "$engine" tag "$source" "$image"
  info=$(inspect_image "$image")
  if [[ ${info%% *} != "$id" ]]; then
    echo "$image does not match $source" >&2
    exit 1
  fi
  printf 'JATT %s_source=%s\nJATT %s=%s\n' "$role" "$source" "$role" "$info"
done
for role in personal work; do
  # Variables in the command expand inside the offline workspace.
  # shellcheck disable=SC2016
  "$engine" run --rm --pull=never --network none --user vscode --entrypoint /bin/bash "localhost/jatt-$role:v1" -ec '
    export PATH=/home/linuxbrew/.linuxbrew/bin:/usr/local/bin:/usr/bin:/bin
    for tool in gh yq python3; do "$tool" --version; done
    codex=$(/opt/jatt/codex/bin/codex --version)
    claude=$(/opt/jatt/claude --version)
    printf "JATT %s_codex=%s\nJATT %s_claude=%s\n" "$0" "$codex" "$0" "$claude"
  ' "$role"
done
containers=$("$engine" ps -aq)
volumes=$("$engine" volume ls -q)
[[ -z $containers && -z $volumes ]]
check_anonymous
available=$(df --output=avail -B1 / | tail -1)
((available > 4*1024*1024*1024))
printf 'JATT available_bytes=%d\n' "$available"
"$engine" system df
