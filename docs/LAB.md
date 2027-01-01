# Running QA Replay on Virtax

Use a dedicated, disposable personal lab. Never run this against a workplace or production cluster. Calling a real cluster creates and deletes temporary resources and can consume provider credits.

## 1. Check the host

On the target Linux host, run `sh tools/host-check.sh`. This read-only script uses no network, sudo or package installation. Exit 2 indicates a detected blocker, 1 indicates items for review and 0 indicates that the local checks passed. The survey cannot prove that a kernel module will build or that a VM will boot.

Review the [one-server instructions](https://docs.virtax.dev/setup/install/one-server), the [pinned installer](https://github.com/boxd-sh/virtax/blob/v0.1.24/installer/node/install-node.sh) and the [disk reserve](https://github.com/boxd-sh/virtax/issues/2485#issuecomment-8125572977). Check KVM, Linux 6.17 or newer, systemd, matching kernel headers, GCC and DKMS. Check `CONFIG_MAPPING_DIRTY_HELPERS`, the worker's network modules, noninteractive SSH and passwordless sudo. Allow space for the pool, a worker reserve of 20 GiB or 2% of the filesystem if larger, and additional writes. A cloud VM running on KVM may lack nested KVM.

The installer changes services, networking and kernel modules. The official guide says there is no uninstall command. Use a host that can be discarded. The normal project commands never provision the host.

## 2. Use an existing single-node lab

This project targets Virtax and the TypeScript SDK at 0.1.24. Check the actual server version. Install project dependencies only where authorized, as described in the [README](../README.md). Provide a trusted API endpoint, a dedicated credential and `QA_LAB=personal`. The two options below are alternatives.

**On the lab host itself** the standard single-node API uses port 7400. Use the actual IPv4 address assigned to the cluster on this computer and the installer state directory. Keep the service private with the provider's network controls. A guest needs no inbound ports. Only enable same-host mode when the whole cluster and its leader are trusted and on the same personal server.

```sh
# Replace these two paths/values before running on an authorized single node.
export VIRTAX_API='REPLACE_WITH_ASSIGNED_IPV4'
export QA_LAB=personal QA_SAME_HOST=1
VIRTAX_API_KEY="$(cat /path/to/.virtax-state/api-key)" node tools/deliver.ts --virtax
```

**From a separate test machine** use the cluster's trusted HTTPS DNS name on 443, with no port or path. The default single-node plaintext interface is unsuitable across the Internet. Leave `QA_SAME_HOST` unset. Supply the credential through a protected local file or a secrets manager.

```sh
export QA_LAB=personal VIRTAX_API='https://your-lab.example'
VIRTAX_API_KEY="$(cat /path/to/dedicated-key)" node tools/deliver.ts --virtax
```

The delivery command defaults to the pinned [multi-platform Node 24 image](https://github.com/docker-library/repo-info/blob/master/repos/node/remote/24-bookworm-slim.md) in `src/audit.ts`. Using `node src/run.ts --virtax` without rendering also requires `QA_IMAGE=docker.io/library/node@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202`. Confirm that the lab can fetch it and boot `/usr/local/bin/node`. Keep keys out of logs, traces and videos.

## 3. Optional disposable GitHub CI experiment

The repository includes [Virtax QA Replay](../.github/workflows/virtax.yml). Run it manually through Actions on the default branch of a personal private repository. It checks out that commit with read-only permissions. Pushing code does not start the job. The live option defaults to off. Use the workflow below only if you prefer a standalone copy.

`python3 tools/ipad-workflow.py > virtax-ipad.yml` generates a self-contained workflow with the project sources in readable shell here-documents. It reads a fixed file list. The generated workflow is inactive until its owner adds it to the default branch of a private personal QA Replay repository as `.github/workflows/virtax-ipad.yml` and runs it manually. The source is frozen when generated. Regenerate it after changes.

- The unchecked **live** option runs diagnostics only. A new job can receive a different host.
- In the repository workflow, the live job first checks the KVM API on its disposable GitHub-hosted Ubuntu VM. If needed, it removes unused preinstalled Android, Haskell, .NET or Swift SDKs on that VM to free space. It stops reclaiming space once 38 GiB are free. The first unmodified runner had 12 GiB free, below the 20 GiB worker reserve.
- A checked **live** option requests a system installation on GitHub's temporary Ubuntu 26.04 runner. Review `tools/github-lab.sh` first. The recipe checks KVM and available disk before setup and recalculates space before installation. It preserves the worker reserve, a 4 GiB margin and 8–12 GiB for the pool. On a typical host this requires 32 GiB free, or 24 GiB plus 9 GiB on a separate temporary volume at `/mnt`. GitHub's [documented standard storage](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) is smaller. Actual capacity is uncertain. Run `python3 -B test/lab_config_test.py` for the offline storage and installation guard tests.
- It uses pinned GitHub actions, project dependencies from the lockfile, a loopback SSH daemon with job-specific keys and the SHA-256 checked [0.1.24 installer](https://storage.googleapis.com/virtax-releases/releases/0.1.24/SHA256SUMS). It installs FFmpeg, adapts the [single-node example](https://github.com/boxd-sh/virtax/blob/v0.1.24/installer/single-node.example.toml) and calls the installer only in the live job. Workloads receive no public port. The job expires in 25 minutes.
- The successful live job uploads only the review files to the private run for one day. It excludes traces, SSH keys, installer state and install logs. No persistent server is provided. This experiment is solely for CI testing of this project. Check the [Actions quota](https://docs.github.com/en/billing/concepts/product-billing/github-actions) before any dispatch.
- The [repository workflow passed on 1 January 2027](HACKATHON.md#live-run). It uses the installer's private control address for the local SSH tunnel and the assigned host address for the SDK. See [the single-node address selection](https://github.com/boxd-sh/virtax/blob/v0.1.24/installer/src/one_host.rs) and [the control API tunnel](https://github.com/boxd-sh/virtax/blob/v0.1.24/installer/src/control_api.rs). The standalone generator includes the same disk preparation. Its reconstructed sources and shell syntax were checked locally.

## 4. Confirm the result

For the compact export, extract the Actions ZIP and run `node tools/verify-review.ts --review <id>/review-virtax` from the corresponding checkout, using the extracted folder's full path. The example in this repository is `node tools/verify-review.ts --review docs/live`. This checks the recorded values, source fingerprints, cleanup, lineage and exported file hashes. The next command applies to the complete working directory on the original test runner.

Run `node src/verify.ts artifacts/<id>`. Look for mode `virtax`, the cluster build, distinct points, five distinct restore disks, the same receipt and visit in A/D/E and observed totals of €80, €80, €100, €80 and €100. Confirm the cleanup inventory and review the public-facing video. The report's `ms` measurements include client overhead.

If a run is interrupted, inspect the run's `replay=<id>` label in the cluster and reconcile ownership before removing anything. An interrupted remote request can leave objects behind. The checks cover objects bearing that label and the known owned resources. They do not prove the absence of all possible orphaned data.

[SDK reference](https://docs.virtax.dev/reference/typescript-sdk) · [Fork a running VM](https://docs.virtax.dev/build/fork) · [Host module](https://docs.virtax.dev/internals/host-module)
