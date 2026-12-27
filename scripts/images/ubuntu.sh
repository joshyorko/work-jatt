#!/usr/bin/env bash
set -euo pipefail
source /etc/os-release
[[ $ID == ubuntu && $VERSION_CODENAME == stonking ]]
export DEBIAN_FRONTEND=noninteractive
repo=https://download.docker.com/linux/ubuntu
install -d /etc/apt/keyrings
curl -4fsSL --retry 3 "$repo/gpg" -o /etc/apt/keyrings/docker.asc
echo '1500c1f56fa9e26b9b8f42452a553675796ade0807cdce11975eb98170b3a570  /etc/apt/keyrings/docker.asc' | sha256sum --check
chmod 0644 /etc/apt/keyrings/docker.asc
echo "deb [arch=amd64 signed-by=/etc/apt/keyrings/docker.asc] $repo stonking stable" > /etc/apt/sources.list.d/docker.list
apt=(apt-get -o Acquire::ForceIPv4=1 -o Acquire::Languages=none -o Acquire::Retries=2 -o DPkg::Lock::Timeout=120)
"${apt[@]}" -qq update -eany
"${apt[@]}" -qy install --no-install-recommends git qemu-guest-agent docker-ce docker-ce-cli docker-buildx-plugin docker-compose-plugin
usermod -aG docker devsy
systemctl enable --now docker
docker info >/dev/null
docker buildx version
runtime=docker
apt-get clean
rm -rf /var/lib/apt/lists/*
