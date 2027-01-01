#!/usr/bin/env bash
# Optional recipe solely for the owner's disposable GitHub-hosted CI job.
# Never run on a workstation or a persistent server.
set -euo pipefail
if [[ ${GITHUB_ACTIONS:-} != true || ${QA_RUNNER:-} != github-hosted ||
      ${GITHUB_EVENT_NAME:-} != workflow_dispatch || ${QA_INSTALL_ON_DISPOSABLE_RUNNER:-} != YES ||
      -z ${GITHUB_ACTOR:-} || ${GITHUB_ACTOR:-} != "${GITHUB_REPOSITORY_OWNER:-}" ]]; then
  echo 'Refusing installation outside the manual personal runner job.' >&2
  exit 2
fi
[[ "$(uname -m)" == x86_64 && -c /dev/kvm && ! -e /var/lib/virtax ]]
[[ "$(cat /proc/1/comm)" == systemd && "$(id -u)" != 0 ]]
sudo -n true
# Verify KVM's API without making a VM or changing device permissions.
sudo -n /usr/bin/python3 -I -B -c 'import fcntl, os, sys
fd = os.open("/dev/kvm",os.O_RDWR)
sys.exit(0 if fcntl.ioctl(fd,0xAE00) == 12 else 1)'
python3 -I -B tools/lab-config.py --check-storage
root=$PWD
work=$(mktemp -d "$HOME/qa-replay.XXXXXXXX")
chmod 700 "$work"
cd "$work"
command -v google-chrome >/dev/null
sudo -n apt-get update -qq
if [[ ! -x /usr/sbin/sshd ]]; then
  # Never start the distribution's public SSH listener to run this local lab.
  sudo -n systemctl mask --runtime ssh.service ssh.socket
  sudo -n env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends openssh-server
  test -x /usr/sbin/sshd
fi
sudo -n env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ffmpeg
umask 077
curl --proto '=https' -fsS --retry 2 -o virtax-install https://storage.googleapis.com/virtax-releases/releases/0.1.24/virtax-install-linux-x86_64
echo 'e792cdbfb2a5cbf0a87d555f7ec4acbb6aad9674833d31645139b2cf255b6869  virtax-install' | sha256sum --check
chmod 700 virtax-install
./virtax-install init --example single-node
ip -j -4 route get 1.1.1.1 >route.json
python3 -I -B "$root/tools/lab-config.py" cluster.toml route.json >endpoint
control=$(cat endpoint)
ip -j -4 addr show | python3 -I -B -c 'import json,sys
assert sys.argv[1] in [a["local"] for n in json.load(sys.stdin) for a in n["addr_info"]]' "$control"
# Refuse to alter an existing SSH setup. The temporary server for the installer
# accepts only this ephemeral key and listens only on 127.0.0.1. Virtax
# installer/src/control_api.rs uses ssh -L to check the leader. Unlike the
# SDK, it uses the control node's private address. installer/src/one_host.rs
# chooses the first non-overlapping /29 from RANGES and assigns index 3.
ssh-keygen -q -t ed25519 -N '' -f "$work/client"
ssh-keygen -q -t ed25519 -N '' -f "$work/server"
printf '[127.0.0.1]:22991 %s\n' "$(cat server.pub)" >known_hosts
cat >sshd.conf <<EOF
ListenAddress 127.0.0.1
Port 22991
HostKey $work/server
PidFile $work/sshd.pid
AuthorizedKeysFile $work/client.pub
AllowUsers $(id -un)
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
AuthenticationMethods publickey
AllowTcpForwarding local
PermitOpen 10.255.255.251:7400 172.31.255.251:7400 192.168.255.251:7400
AllowStreamLocalForwarding no
AllowAgentForwarding no
X11Forwarding no
UsePAM yes
EOF
cat >client.conf <<EOF
Host qa-runner
  HostName 127.0.0.1
  Port 22991
  User $(id -un)
  IdentityFile $work/client
  IdentitiesOnly yes
  StrictHostKeyChecking yes
  UserKnownHostsFile $work/known_hosts
EOF
sudo -n mkdir -p /run/sshd
sudo -n /usr/sbin/sshd -t -f "$work/sshd.conf"
sudo -n /usr/sbin/sshd -f "$work/sshd.conf"
mkdir bin
printf '#!/bin/sh\nexec /usr/bin/ssh -F "%s/client.conf" "$@"\n' "$work" >bin/ssh
chmod 700 bin/ssh
export PATH="$work/bin:$PATH"
ssh -o BatchMode=yes qa-runner sudo -n true
echo 'Validating the generated single-node configuration'
./virtax-install up cluster.toml --dry-run >dry-run.log 2>&1 || { echo 'Virtax dry run refused.'; exit 1; }
echo 'Provisioning the disposable Virtax lab'
if ! ./virtax-install up cluster.toml >install.log 2>&1; then
  # Only emit known failure categories. Private installer output stays local.
  for reason in 'DKMS' 'SSH failed' 'not enough' 'no space left' 'missing headers' 'preflight refused' 'timed out' 'in use' 'not supported' 'leader election' 'healthy capacity' 'failed to build' 'refused' 'permission denied' 'module verification' 'failed to load' 'invalid argument' 'read-only' 'failed to start' 'failed to download' 'unreachable' 'failed to connect'; do
    if grep -Fqi "$reason" install.log; then echo "Installer log mentions: $reason"; fi
  done
  if [[ -d /sys/module/virtax_host ]]; then echo 'Host module loaded'; fi
  systemctl list-units --plain --all --no-pager --no-legend 'virtax-*.service' | awk '{print $1, $2, $3, $4}' || true
  df -h /var/lib
  echo 'Virtax setup failed. Private install logs excluded.'
  exit 1
fi
test -d /sys/module/virtax_host || { echo 'The Virtax kernel module did not load.'; exit 1; }
echo 'Virtax kernel module loaded'
dkms status | grep -i '^virtax' | cut -c1-105 || true
df -h /var/lib
test -s .virtax-state/api-key
export QA_LAB=personal QA_SAME_HOST=1
VIRTAX_API=$control
VIRTAX_API_KEY=$(cat .virtax-state/api-key)
test -n "$VIRTAX_API_KEY"
echo "::add-mask::$VIRTAX_API_KEY"
export VIRTAX_API VIRTAX_API_KEY
cd "$root"
export QA_CHROMIUM
QA_CHROMIUM=$(command -v google-chrome)
# Invoke Node directly. No npm package scripts run while the API key is set.
node tools/deliver.ts --virtax
