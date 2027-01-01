#!/usr/bin/env bash
# Only for the GitHub-hosted throwaway Ubuntu image, before installing dependencies.
set -euo pipefail
if [[ ${GITHUB_ACTIONS:-} != true || ${QA_RUNNER:-} != github-hosted ||
      ${RUNNER_ENVIRONMENT:-} != github-hosted ||
      ${GITHUB_EVENT_NAME:-} != workflow_dispatch || ${QA_INSTALL_ON_DISPOSABLE_RUNNER:-} != YES ||
      -z ${GITHUB_ACTOR:-} || ${GITHUB_ACTOR:-} != "${GITHUB_REPOSITORY_OWNER:-}" ]]; then
  echo 'Refusing space preparation outside the manual personal runner job.' >&2
  exit 2
fi
[[ -c /dev/kvm && ! -e /var/lib/virtax && "$(id -u)" != 0 ]]
grep -qx 'ID=ubuntu' /etc/os-release
grep -qx 'VERSION_ID="26.04"' /etc/os-release
sudo -n /usr/bin/python3 -I -B -c 'import fcntl, os, sys
fd = os.open("/dev/kvm",os.O_RDWR)
version = fcntl.ioctl(fd,0xAE00)
print("KVM_GET_API_VERSION =", version)
sys.exit(0 if version == 12 else 1)'
df -h /var/lib /mnt
# Fixed list of preinstalled SDKs unused by this job. Never follow a symlink,
# enter a separate filesystem, or change the checkout or runner tool cache.
for sdk in /usr/local/lib/android/sdk /usr/local/.ghcup /usr/share/dotnet /usr/share/swift /opt/ghc; do
  if (( $(df -B1 --output=avail /var/lib | tail -1) >= 38 * 1024**3 )); then break; fi
  [[ -d $sdk && $(realpath -e -- "$sdk") == "$sdk" ]] || continue
  [[ $(stat -c %d "$sdk") == "$(stat -c %d /var/lib)" ]] || continue
  if mountpoint -q "$sdk"; then continue; fi
  echo "Reclaiming the preinstalled $sdk on this job VM"
  sudo -n rm -rf --one-file-system -- "$sdk"
  df -h /var/lib
done
