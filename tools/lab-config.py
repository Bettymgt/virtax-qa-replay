"""Adapt only the pinned single-node example, in the disposable lab directory."""
from ipaddress import IPv4Address, IPv4Network
from pathlib import Path
import json
import re
import sys
import tomllib


def configure(template, route):
    ip = IPv4Address(route["prefsrc"])
    iface = route["dev"]
    if not any(ip in net for net in PRIVATE) or not re.fullmatch(r"[a-zA-Z0-9_.-]{1,15}", iface):
        raise ValueError("Expected a private IPv4 address and an Ethernet interface")
    changes = {
        'version = "latest"': 'version = "0.1.24"',
        'ssh = "ubuntu@192.0.2.10"': 'ssh = "qa-runner"',
        'outside = "eth0"': f'outside = "{iface}"',
        'size = "64GiB"': 'size = "12GiB"',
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
            spec["worker"][0]["storage"]["pools"]["local"]["size"] != "12GiB" or
            spec["release"]["version"] != "0.1.24"):
        raise ValueError("Unexpected cluster configuration")
    return template, str(ip)


PRIVATE = [IPv4Network(s) for s in ("10.0.0.0/8", "192.168.0.0/16", "172.16.0.0/12")]

if __name__ == "__main__":
    path = Path(sys.argv[1])
    template, addr = configure(path.read_text(), json.loads(Path(sys.argv[2]).read_text())[0])
    path.write_text(template)
    print(addr)
