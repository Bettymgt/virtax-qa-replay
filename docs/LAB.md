# Validating a personal Virtax lab

The following operations are distinct. A host survey never provisions anything. A live run creates temporary machines, points and disks on an already operating personal lab. Do not use a production or employer-managed environment.

## 1. Read-only host survey

Run `sh tools/host-check.sh` inside the intended Linux host. The script prints targeted capability checks without a hostname, IP addresses or account names. It does not call sudo, install packages, create a VM or modify settings. Exit 2 means a blocker was detected, 1 means manual checks remain, 0 means no local warning. An exit code of 0 cannot guarantee that the host module builds or loads.

The [installer](https://github.com/boxd-sh/virtax/blob/v0.1.24/installer/node/install-node.sh#L1047-L1254) needs more than /dev/kvm. In particular CONFIG_MAPPING_DIRTY_HELPERS must be built in. Check that the Linux kernel is at least 6.17, with matching headers or build tree, GCC major version and DKMS support. Verify KVM access, systemd, SSH with passwordless sudo, Ethernet, routing, firewall rules and disk space on the physical backing drive. The single-node pool defaults to 64 GiB. Forks can consume additional memory.

No automatic installer is provided. The [one-server documentation](https://docs.virtax.dev/setup/install/one-server) warns that the installer has no uninstall command. Reserve a disposable personal machine.

## 2. Protocol check

For a separate environment where the official `virtax@0.1.24` npm package is already available, run `node tools/sdk-contract.ts`. This uses the SDK's own `virtax/testing` fake control plane on loopback. It exercises capture, readiness, disk copy, resume and cleanup. It does not boot a guest. This check passed in the development cloud. The full command `npm run demo:sdk` also uses the official simulator with a custom loopback guest tunnel. It runs both real Playwright and real HTTP calls without a virtual machine.

## 3. Real run, only after the personal lab is approved and provisioned

Use the TypeScript SDK 0.1.24 with a compatible cluster. In the runner's environment provide all four settings.

| Name | Meaning |
|---|---|
| QA_LAB | Must be exactly `personal` |
| VIRTAX_API | Trusted HTTPS control endpoint reachable from the runner |
| VIRTAX_API_KEY | Dedicated lab credential, supplied privately only to the runner |
| QA_IMAGE | Official Node image pinned by digest |

A candidate multi-platform image is `docker.io/library/node@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202`, listed for [node:24-bookworm-slim](https://github.com/docker-library/repo-info/blob/master/repos/node/remote/24-bookworm-slim.md) on 28 December 2026. The guest expects /usr/local/bin/node. Registry resolution and boot on Virtax remain untested. The image is fetched by the lab. Confirm capacity and network costs before any real run.

The lab command is `node src/run.ts --virtax`. It never falls back to local simulation. The plain HTTP endpoint of a minimal one-server setup will not satisfy this project's HTTPS check. Do not disable TLS validation. A private endpoint with a trusted certificate is required for this implementation.

Verify the live evidence using `node src/verify.ts artifacts/RUN`. Check for mode `virtax`, two distinct point IDs, five distinct machine IDs, matching receipt in A/D/E and observed totals of 80, 80, 100, 80, 100 euros. Preserve a redacted recording of the cluster view and the process output, including the actual run label. Never record the operator key.

Inspect the cluster for leftover objects with label `replay=RUN`. An interrupted request may have created an object before its response was lost. Reconcile ownership before removing anything. No broad delete operation is included. A failed cleanup makes the runner exit with an error even if the price assertions passed.

References · [SDK](https://docs.virtax.dev/reference/typescript-sdk) · [Points](https://docs.virtax.dev/concepts/points) · [Host module](https://docs.virtax.dev/internals/host-module)
