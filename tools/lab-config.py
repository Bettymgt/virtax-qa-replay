"""Adapt only the pinned single-node example, in the disposable lab directory."""
from ipaddress import IPv4Address, IPv4Network
from pathlib import Path
from shutil import disk_usage
import json
import re
import sys
import tomllib


GIB = 1 << 30
DEFAULT_FILE = "/var/lib/virtax/pool.img"
EXTRA_FILE = "/mnt/virtax-qa-ci-pool.img"


def choose_pool(total, free, separate_free=0):
    """Keep the worker reserve intact. Allow another 4 GiB for setup and writes."""
    reserve = max(20 * GIB, (total + 49) // 50)
    budget = (free - reserve) // GIB - 4
    if budget >= 12:
        return DEFAULT_FILE, 12
    if budget >= 0 and separate_free >= 9 * GIB:
        return EXTRA_FILE, min(12, separate_free // GIB - 1)
    if budget >= 8:
        return DEFAULT_FILE, budget
    raise ValueError("Not enough disk for the worker reserve, 4 GiB margin and 8 GiB test pool")


def available_pool():
    root = Path("/var/lib")
    disk = disk_usage(root)
    extra = Path(EXTRA_FILE)
    free = 0
    if (extra.parent.is_mount() and extra.parent.stat().st_dev != root.stat().st_dev
            and extra.parent.stat().st_uid == 0 and not extra.is_symlink() and not extra.exists()):
        free = disk_usage(extra.parent).free
    return choose_pool(disk.total, disk.free, free)


def configure(template, route, pool=(DEFAULT_FILE, 12)):
    ip = IPv4Address(route["prefsrc"])
    iface = route["dev"]
    filename, size = pool
    if filename not in (DEFAULT_FILE, EXTRA_FILE) or type(size) is not int or not 8 <= size <= 12:
        raise ValueError("Unexpected pool configuration")
    if not any(ip in net for net in PRIVATE) or not re.fullmatch(r"[a-zA-Z0-9_.-]{1,15}", iface):
        raise ValueError("Expected a private IPv4 address and an Ethernet interface")
    changes = {
        'version = "latest"': 'version = "0.1.24"',
        'ssh = "ubuntu@192.0.2.10"': 'ssh = "qa-runner"',
        'outside = "eth0"': f'outside = "{iface}"',
        'file = "/var/lib/virtax/pool.img"': f'file = "{filename}"',
        'size = "64GiB"': f'size = "{size}GiB"',
    }
    for old, new in changes.items():
        if template.count(old) != 1:
            raise ValueError(f"Unrecognized installer example at {old}")
        template = template.replace(old, new)
    template = template.replace("192.0.2.10", str(ip))
    spec = tomllib.loads(template)
    cluster = spec["cluster"]
    if (cluster["at"] != str(ip) or cluster["ssh"] != "qa-runner" or
            len(cluster["ranges"]) != 2 or
            any(r["blocks"] != [f"{ip}/32"] for r in cluster["ranges"]) or
            spec["ingress"][0]["addresses"] != [str(ip)] or
            spec["worker"][0]["storage"]["pools"]["local"]["size"] != f"{size}GiB" or
            spec["worker"][0]["storage"]["pools"]["local"]["file"] != filename or
            spec["release"]["version"] != "0.1.24"):
        raise ValueError("Unexpected cluster configuration")
    return template, str(ip)


PRIVATE = [IPv4Network(s) for s in ("10.0.0.0/8", "192.168.0.0/16", "172.16.0.0/12")]

if __name__ == "__main__":
    try:
        pool = available_pool()
    except ValueError as exc:
        raise SystemExit(str(exc)) from exc
    if sys.argv[1:] == ["--check-storage"]:
        print(f"Test pool: {pool[1]} GiB at {pool[0]}")
        sys.exit(0)
    path = Path(sys.argv[1])
    template, addr = configure(path.read_text(), json.loads(Path(sys.argv[2]).read_text())[0], pool)
    path.write_text(template)
    print(addr)
