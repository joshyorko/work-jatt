#!/usr/bin/env bash
set -euo pipefail
source /etc/os-release
[[ $ID == rocky && $VERSION_ID == 10.2 ]]
dnf -qy install git-core podman qemu-guest-agent curl
install -d /etc/containers/{containers,registries}.conf.d
# Match the provider's rootful Podman workspace contract for host binds.
printf '[containers]\nlabel = false\n' > /etc/containers/containers.conf.d/50-devsy.conf
printf 'unqualified-search-registries = ["docker.io"]\nshort-name-mode = "permissive"\n' > /etc/containers/registries.conf.d/99-devsy.conf
curl -fsSL --retry 3 https://github.com/docker/compose/releases/download/v5.8.1/docker-compose-linux-x86_64 -o /run/jatt-compose
echo 'cf2713394ca63900da5d00e0be12045634cea93a504e1ab2f2ae24eed7f2d359  /run/jatt-compose' | sha256sum --check
install -m 0755 /run/jatt-compose /usr/local/bin/docker-compose
cat > /usr/local/bin/devsy-podman <<'RUNTIME'
#!/bin/sh
if [ "${1-}" = compose ]; then
  shift
  exec sudo -n env DOCKER_HOST=unix:///run/podman/podman.sock /usr/local/bin/docker-compose "$@"
fi
exec sudo -n /usr/bin/podman "$@"
RUNTIME
chmod 0755 /usr/local/bin/devsy-podman
systemctl enable --now podman.socket
podman --remote --url unix:///run/podman/podman.sock info >/dev/null
runtime=/usr/local/bin/devsy-podman
dnf -q clean all
