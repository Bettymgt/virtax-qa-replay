# Technical notes for the Virtax Holiday Hackathon

**Question.** Can a checkout failure be reproduced from the last relevant server state while preserving the original transaction? An isolated store holds one cart entirely in memory. Its baseline endpoint accepts duplicate redemptions. A second code path checks whether the cart already used the coupon.

## What we compare

The runner observes the initial total and redemption count, the first API total, the retry response, the final API total, the browser total and the final count. The fingerprint covers these seven values in a fixed order. The first request comes from Playwright's API client. A fresh Chromium context drives the retry and checks its response. IDs and timings are recorded separately.

D and E start at the transaction boundary instead of the empty cart. Their initial state is checked against P1 before normalizing the initial total and count to compare the remaining observations with A and C. D and E must retain A's visit and receipt. The retry never sends the visit ID. The server sees it only during the original redemption. The guard changes the coupon rule at a controlled point in the experiment. No model generates a patch during testing.

## Validation to date

On 1 January 2027 the five independent SDK simulations produced 25 different branch instances, five distinct first receipts and matching per-branch fingerprints across trials. All five runs observed €80, €80, €100, €80 and €100 for A through E. The simulated control plane reported no remaining run-labelled resources after cleanup. The browser, API client and TCP streams ran locally.

The SDK simulator models disk, point and machine state. For each simulated machine a test hook starts a local HTTP server and copies the cart data at capture time. The SDK's test tunnel is connected to that server. These observations cannot establish KVM compatibility or estimate real snapshot performance. The [live procedure](LAB.md) uses the SDK against a separately provisioned cluster and never loads those hooks.

## Limits

The experiment restores server state only. It deliberately excludes browser history, external databases, queues and payment processors. Real applications with external side effects need isolation or independent snapshots of those services. Each timings table describes one run and includes orchestration and HTTP readiness. No speedup claim is made.

[Official challenge and judging](https://virtax.dev/hackathon/) · [Virtax points](https://docs.virtax.dev/concepts/points) · [SDK](https://docs.virtax.dev/reference/typescript-sdk)
