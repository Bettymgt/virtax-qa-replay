#!/bin/sh
# QA Replay • Cloud host survey for Virtax 0.1.24. Read only. No sudo, network, install or VM.
# Paste the entire block in a Linux shell. The subshell keeps the session open.
(
# Based on the v0.1.24 Debian/Ubuntu preflight. Unknown is never a pass.
LC_ALL=C
export LC_ALL
failures=0
unknown=0
pass() { printf 'OK     %s\n' "$*"; }
block() { failures=$((failures+1)); printf 'BLOCK  %s\n' "$*"; }
review() { unknown=$((unknown+1)); printf 'CHECK  %s\n' "$*"; }
k=$(uname -r)
arch=$(uname -m)
at_least() { printf '%s\n%s\n' "$2" "$1" | sort -V | head -1 | grep -Fxq "$2"; }
printf 'QA Replay | read-only | %s %s\n' "$arch" "$k"
case "$arch" in x86_64|aarch64) pass "architecture" ;; *) block "requires x86_64 or aarch64" ;; esac
case "$k" in *[Ww][Ss][Ll]*|*microsoft*) review "WSL kernel: verify header source and free space on the Windows drive" ;; esac
if at_least "${k%%-*}" 6.17; then pass "Linux >= 6.17"; else block "Linux < 6.17"; fi
os=$(sed -n 's/^PRETTY_NAME=//p' /etc/os-release 2>/dev/null)
printf 'INFO   %s\n' "$os"
libc=$(getconf GNU_LIBC_VERSION 2>/dev/null | awk '{print $2}')
if [ -n "$libc" ] && at_least "$libc" 2.34; then pass "glibc $libc"; else review "glibc >= 2.34"; fi
if [ "$arch" = x86_64 ]; then
  ext=$(grep -Ewo 'vmx|svm' /proc/cpuinfo | head -1)
  if [ -n "$ext" ]; then pass "CPU flag $ext"; else review "no VMX/SVM flag visible"; fi
fi
if [ ! -c /dev/kvm ]; then
  block "no /dev/kvm"
elif [ ! -r /dev/kvm ] || [ ! -w /dev/kvm ]; then
  review "KVM device exists, current account lacks read/write"
elif command -v python3 >/dev/null 2>&1; then
  api=$(python3 -B -c 'import os,fcntl; print(fcntl.ioctl(os.open("/dev/kvm",os.O_RDONLY),0xAE00))' 2>/dev/null)
  if [ "$api" = 12 ]; then pass "KVM_GET_API_VERSION = 12"; else review "KVM ioctl unavailable"; fi
else
  review "KVM device accessible, API not tested"
fi
if [ "$(cat /proc/1/comm)" = systemd ]; then pass "systemd PID 1"; else block "systemd not PID 1"; fi
mem=$(awk '/^MemTotal:/ {print int($2/1024)}' /proc/meminfo)
limit=$(cat /sys/fs/cgroup/memory.max 2>/dev/null)
case "$limit" in ''|*[!0-9]*) ;; *) avail=$((limit/1048576)); if [ "$avail" -lt "$mem" ]; then mem=$avail; fi ;; esac
if [ "$mem" -lt 2048 ]; then block "$mem MiB RAM"; elif [ "$mem" -lt 4096 ]; then review "$mem MiB RAM, little VM headroom"; else pass "$mem MiB RAM"; fi
# Hypothesis: the default pool and worker share a filesystem under /var/lib.
where=/var/lib/virtax
if [ ! -d "$where" ]; then where=/var/lib; fi
if [ ! -d "$where" ]; then where=/; fi
set -- $(df -Pk "$where" | awk 'END {print $2, $4}')
case "$1/$2" in
  /|/*|*/|*[!0-9/]*) review "worker disk space unavailable" ;;
  *)
    reserve=$((($1+49)/50))
    if [ "$reserve" -lt 20971520 ]; then reserve=20971520; fi
    printf 'INFO   %s GiB free at %s, worker reserve >= %s GiB\n' "$(($2/1048576))" "$where" "$((reserve/1048576))"
    if [ "$2" -lt "$reserve" ]; then
      block "below worker reserve (max of 20 GiB and 2% of filesystem)"
    elif [ "$2" -lt "$((reserve+67108864))" ]; then
      review "size the pool below 64 GiB and leave room for writes and OS"
    else
      pass "space for default 64 GiB pool plus reserve, check write margin"
    fi ;;
esac
build=/lib/modules/$k/build
cfg=
for f in "$build/include/config/auto.conf" "/boot/config-$k"; do
  if [ -r "$f" ]; then cfg=$f; break; fi
done
if [ ! -r "$build/include/config/auto.conf" ]; then review "no prepared build tree for this exact kernel"; else pass "build tree"; fi
if [ -z "$cfg" ]; then
  block "no auto.conf or /boot config readable by Virtax installer"
  if [ -r /proc/config.gz ] && command -v zcat >/dev/null 2>&1; then cfg=/proc/config.gz; fi
fi
if [ -n "$cfg" ]; then
  if [ "$cfg" = /proc/config.gz ]; then config=$(zcat "$cfg"); else config=$(cat "$cfg"); fi
  value() { printf '%s\n' "$config" | sed -n "s/^CONFIG_$1=//p"; }
  for option in MODULES MAPPING_DIRTY_HELPERS BPF_SYSCALL NET_XGRESS NF_TABLES_IPV4; do
    if [ "$(value "$option")" = y ]; then pass "CONFIG_$option=y"; else block "CONFIG_$option not y"; fi
  done
  if [ "$arch" = aarch64 ] && [ "$(value ARM64_4K_PAGES)" != y ]; then block "arm64 host needs 4 KiB pages"; fi
  for pair in DUMMY:dummy GENEVE:geneve TUN:tun VHOST_NET:vhost_net NF_TABLES:nf_tables NFT_NAT:nft_chain_nat NFT_MASQ:nft_masq VETH:veth; do
    option=${pair%:*}
    if [ "$(value "$option")" != y ] && ! modinfo -k "$k" "${pair#*:}" >/dev/null 2>&1; then review "check driver ${pair#*:} (CONFIG_$option)"; fi
  done
  if [ "$(value VHOST_VSOCK)" != y ] && ! modinfo -k "$k" vhost_vsock >/dev/null 2>&1; then review "check vhost_vsock for this kernel"; fi
  if [ "$(value CC_IS_CLANG)" = y ]; then block "Virtax 0.1.24 rejects Clang-built kernels"; fi
  gccver=$(value GCC_VERSION)
  if [ -n "$gccver" ]; then
    major=$((gccver/10000))
    if command -v "gcc-$major" >/dev/null || [ "$(gcc -dumpversion 2>/dev/null | cut -d. -f1)" = "$major" ]; then pass "GCC $major"; else review "GCC $major missing"; fi
  fi
else
  review "no kernel configuration for inspection"
fi
if [ "$(cat /proc/sys/kernel/modules_disabled 2>/dev/null)" = 1 ]; then block "module loading disabled"; fi
dkmsver=
if command -v dpkg-query >/dev/null 2>&1; then
  if [ "$(dpkg-query -W -f='${db:Status-Abbrev}' dkms 2>/dev/null)" = 'ii ' ]; then
    dkmsver=$(dpkg-query -W -f='${Version}' dkms 2>/dev/null) || dkmsver=
  fi
elif command -v rpm >/dev/null 2>&1; then
  dkmsver=$(rpm -q --qf '%{VERSION}' dkms 2>/dev/null) || dkmsver=
fi
if [ -n "$dkmsver" ] && at_least "$dkmsver" 3.0.11; then pass "DKMS $dkmsver"; else review "check DKMS >= 3.0.11"; fi
if [ -d /sys/module/virtax_host ]; then pass "virtax_host visible"; else review "virtax_host not loaded (expected before provisioning)"; fi
printf '\n'
if [ "$failures" -gt 0 ]; then
  printf 'NO GO pour cet hôte en l’état. Lire les lignes BLOCK.\n'
elif [ "$unknown" -gt 0 ]; then
  printf 'À VÉRIFIER avant installation. Lire les lignes CHECK.\n'
else
  printf 'CANDIDAT à un essai. Compatibilité réelle à démontrer.\n'
fi
printf 'RESULT %s blocker(s), %s item(s) to review. No installation or VM creation.\n' "$failures" "$unknown"
printf 'Manual checks remain: SSH/sudo, Ethernet, routing, ports, module loading and a real VM.\n'
if [ "$failures" -gt 0 ]; then exit 2; fi
if [ "$unknown" -gt 0 ]; then exit 1; fi
exit 0
)
