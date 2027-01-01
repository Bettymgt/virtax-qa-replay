# Technical notes for the Virtax Holiday Hackathon

**Question.** Can a checkout failure be reproduced from the last relevant server state while preserving the original transaction? An isolated store holds one cart entirely in memory. Its baseline endpoint accepts duplicate redemptions. A second code path checks whether the cart already used the coupon.

## What we compare

The runner observes the initial total and redemption count, the first API total, the retry response, the final API total, the browser total and the final count. The fingerprint covers these seven values in a fixed order. The first request comes from Playwright's API client. A fresh Chromium context drives the retry and checks its response. IDs and timings are recorded separately.

D and E start at the transaction boundary instead of the empty cart. Their initial state is checked against P1 before normalizing the initial total and count to compare the remaining observations with A and C. D and E must retain A's visit and receipt. The retry never sends the visit ID. The server sees it only during the original redemption. The guard changes the coupon rule at a controlled point in the experiment. No model generates a patch during testing.

## Live run

On 1 January 2027 at 22:10 UTC, [GitHub Actions run 4](https://github.com/Bettymgt/virtax-qa-replay/actions/runs/53206734388) ran the live experiment on [commit 4c2006b](https://github.com/Bettymgt/virtax-qa-replay/commit/4c2006b4500b426afb769d0dfdfa48c943d703c0). The run ID was `5e43a05757a`. The [manifest](live/manifest.json) records Virtax build `725b80e7220e75ca`, rules 12, the pinned image and the complete lineage.

The GitHub-hosted server ran Ubuntu 26.04.1 LTS, Linux `7.0.0-1024-azure`, x86-64 with SVM, systemd and 7,931 MiB of RAM. The KVM ioctl returned API version 12 under sudo. DKMS reported `virtax-host/0.1.24` installed for this kernel and the job checked that the module had loaded. The job reclaimed space from unused SDKs and selected a 12 GiB test pool with 37 GiB free before provisioning. Each new job receives a different host.

P0 captured the €120 cart in 3,358 ms. P1 captured A's €100 cart after the first redemption in 189 ms. The table shows elapsed time from requesting a disk copy to a successful guest HTTP response. Visit suffixes are shown for readability. The verifier compares the full visit and receipt IDs.

| Branch | Restored from | Visit suffix | HTTP ready | API | Browser |
|---|---|---|---:|---:|---:|
| A | P0 | d9bcc39 | 273 ms | €80 | €80 |
| B | P0 | 678496a | 249 ms | €80 | €80 |
| C | P0 | eeeb907 | 232 ms | €100 | €100 |
| D | P1 | d9bcc39 | 233 ms | €80 | €80 |
| E | P1 | d9bcc39 | 251 ms | €100 | €100 |

Five independent restores used five distinct writable disks. A, D and E shared one receipt. The final inventory for this run contained zero machines, disks and points. One real run demonstrates this scenario on this host. It cannot establish a typical latency or the capacity of a future runner.

The six files in [live](live/) are the original review export. GitHub recorded SHA-256 `9d181df3f0d566fc89a2e3a62feea3f60d546c5218d5f04a2e587664ff124737` for artifact ZIP `18427364367`. Its contents include [individual checksums](live/SHA256SUMS). Run `node tools/verify-review.ts --review docs/live` at the repository root to verify the export. Private traces and setup logs are excluded.

## SDK simulations

On 1 January 2027 the five independent SDK simulations produced 25 different branch instances, five distinct first receipts and matching per-branch fingerprints across trials. All five runs observed €80, €80, €100, €80 and €100 for A through E. The simulated control plane reported no remaining run-labelled resources after cleanup. The browser, API client and TCP streams ran locally.

The [SDK simulation](sdk-example.png) models disk, point and machine state. For each simulated machine a test hook starts a local HTTP server and copies the cart data at capture time. The SDK's test tunnel is connected to that server. These observations cannot establish KVM compatibility or estimate real snapshot performance. The [live procedure](LAB.md) uses the SDK against a separately provisioned cluster and never loads those hooks.

## Limits

The experiment restores server state only. It deliberately excludes browser history, external databases, queues and payment processors. Real applications with external side effects need isolation or independent snapshots of those services. Each timing table describes one run and includes orchestration and HTTP readiness. No speedup claim is made.

[Official challenge and judging](https://virtax.dev/hackathon/) · [Virtax points](https://docs.virtax.dev/concepts/points) · [SDK](https://docs.virtax.dev/reference/typescript-sdk)
