#!/usr/bin/env bash
set -euo pipefail

# Only public inputs. Never pass registry credentials or the caller's home.
work=ghcr.io/jyorko/work-jatt-prebuild@sha256:4507e72ea4d1cfd573fd94ff5cc302aa7516cc49e98b1cca8ee0ca2e5a955f47
webtop=ghcr.io/joshyorko/webtop-os@sha256:9a90596cb45aba948a61777e0ab1579a933c455a01b128b24fe2871cd485f752
cd /run/jatt-build
engine=docker
if [[ -x /usr/local/bin/devsy-podman ]]; then
  engine=podman
fi

echo "Caching Personal workspace"
"$engine" build -t localhost/jatt-personal:v1 -f Dockerfile.prebuild .
echo "Caching Work workspace"
cat > Dockerfile.work <<EOF
FROM localhost/jatt-personal:v1 AS tools
FROM $work
COPY --from=tools /opt/jatt/codex /opt/jatt/codex
COPY --from=tools /opt/jatt/claude /opt/jatt/claude
EOF
"$engine" build -t localhost/jatt-work:v1 -f Dockerfile.work .
echo "Caching Webtop"
"$engine" pull "$webtop"
"$engine" tag "$webtop" localhost/jatt-webtop:v1

for role in personal work webtop; do
  image=localhost/jatt-$role:v1
  printf 'JATT %s=%s\n' "$role" "$("$engine" image inspect --format '{{.Id}} {{.Size}}' "$image")"
done
for role in personal work; do
  "$engine" run --rm --network none --user vscode --entrypoint /bin/bash localhost/jatt-$role:v1 -ec '
    export PATH=/home/linuxbrew/.linuxbrew/bin:/usr/local/bin:/usr/bin:/bin
    for tool in gh yq python3; do command -v "$tool"; done
    /opt/jatt/codex/bin/codex --version
    /opt/jatt/claude --version
  '
done
if [[ $engine == docker ]]; then
  docker builder prune -af
else
  podman image prune -f
fi
test -z "$("$engine" ps -aq)"
test -z "$("$engine" volume ls -q)"
test ! -e /root/.docker/config.json
test ! -e /root/.config/containers/auth.json
available=$(df --output=avail -B1 / | tail -1)
((available > 4*1024*1024*1024))
printf 'JATT available_bytes=%d\n' "$available"
"$engine" system df
