#!/usr/bin/env bash
set -euo pipefail
systemctl enable --now qemu-guest-agent
printf 'vkms\n' > /etc/modules-load.d/jatt.conf
modprobe vkms
test -c /dev/dri/card1 || test -c /dev/dri/card0
test -c /dev/kvm
"$runtime" info >/dev/null
printf 'JATT os=%s\n' "$PRETTY_NAME"
printf 'JATT kernel=%s\n' "$(uname -r)"
printf 'JATT git=%s\n' "$(git --version)"
printf 'JATT runtime=%s\n' "$("$runtime" --version)"
printf 'JATT compose=%s\n' "$("$runtime" compose version --short)"
printf 'JATT qemu=%s\n' "$(qemu-ga --version | head -1)"
# Only fingerprint the transient identities. Clones must generate different values.
printf 'JATT machine=%s\n' "$(sha256sum /etc/machine-id | cut -d' ' -f1)"
printf 'JATT host=%s\n' "$(ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub | cut -d' ' -f2)"

if [[ $runtime == docker ]]; then
  systemctl stop docker.socket docker.service containerd.service
else
  systemctl stop podman.socket podman.service
fi
systemctl stop systemd-random-seed.service
cloud-init clean --logs --machine-id --seed
rm -rf /root/.ssh /home/*/.ssh /etc/ssh/ssh_host_* /var/lib/cloud/instances /var/lib/cloud/instance
# This fresh builder contains only anonymous, preloaded images and no containers.
# Preserve the content store, but regenerate daemon and network identities on boot.
rm -rf /var/lib/docker/engine-id /etc/docker/key.json /var/lib/docker/network /var/lib/docker/buildkit
rm -f /var/lib/containerd/io.containerd.grpc.v1.introspection/uuid
rm -f /var/lib/systemd/random-seed /var/lib/dbus/machine-id /var/lib/NetworkManager/{secret_key,*.lease} /var/lib/dhcp/*.leases
rm -f /var/lib/systemd/credential.secret /root/.bash_history /home/*/.bash_history
rm -f /etc/hostname /etc/machine-id
sed -i '/jatt-build-/d' /etc/hosts
rm -f /etc/netplan/50-cloud-init.yaml /etc/NetworkManager/system-connections/cloud-init-*
if grep -q 'jatt-build-' /etc/hosts; then exit 1; fi
printf 'uninitialized\n' >/etc/machine-id
journalctl --rotate
journalctl --vacuum-time=1s
rm -rf /var/log/journal/*
find /var/log -type f -exec truncate -s 0 {} +
test ! -e /var/lib/cloud/instance
test ! -e /var/lib/cloud/seed/nocloud/user-data
test ! -e /var/lib/docker/engine-id
test ! -e /home/devsy/.ssh/authorized_keys
test ! -e /etc/ssh/ssh_host_ed25519_key
test "$(cat /etc/machine-id)" = uninitialized
sync
echo 'JATT sealed=yes'
