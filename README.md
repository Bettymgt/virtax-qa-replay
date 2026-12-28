# Virtax QA Replay

**Can we reproduce a failure without repeating the steps that set it up?** A synthetic store accepts the same €20 coupon twice. QA Replay compares a full reproduction with a retry from the instant just before the second submission. Playwright checks what a shopper sees against what the HTTP API reports.

**Status · 28 December 2026.** Working local prototype. The HTTP calls and Chromium sessions are real. In local mode a snapshot contains serialized cart state. The TypeScript adapter for Virtax 0.1.24, its private TCP bridge and a second checkpoint are implemented. The official SDK has completed all five branches against the official in-memory control plane. Actual KVM-backed VM capture, resume and guest networking still need validation. The local demo does not qualify as a live Virtax run.

[Guide en français](docs/FR.md) · [Lab validation](docs/LAB.md) · [Hackathon requirements](https://virtax.dev/hackathon/)

## What is new

Created during the Holiday Hackathon with Codex assistance. New work includes the synthetic store, the two-checkpoint experiment, full versus resumed comparisons, TypeScript orchestration, TCP relay, evidence verifier, touch report, tests and bilingual film generator. The project uses Playwright, Node.js, Chromium and the Virtax SDK. The store intentionally includes a faulty code path and a corrected variant for the same coupon. It uses no real customer data.

## Reproduce locally

Use an isolated directory with Node.js 24.12 or later and Chromium available. The tested Node runtime was 24.22.3. Set `QA_CHROMIUM` to an existing browser executable if needed. The fallback is /usr/bin/chromium, then the Playwright browser. The repository ships source, not a package cache. A fresh authorized development machine can restore the project dependencies from package-lock.json with `npm ci --ignore-scripts`. A separate browser executable is required. No package or browser installation is needed to read the exported HTML.

```sh
npm run typecheck
npm test
npm run sdk:check
npm run demo:sdk
```

The runner prints the directory under `artifacts/`. Open its `rapport.html` in a browser. Replace RUN below with the printed ID.

```sh
node src/verify.ts artifacts/RUN
node tools/repeat.ts 5 --sdk-test
```

The verification command requires only Node. It checks 18 file digests, the JSONL event stream, the point ancestry, the seven observations per branch, independent instance IDs and the receipt shared by A, D and E. These checks detect inconsistent artifacts. They do not authenticate the producer. The second command starts five fresh local suites, checking all five branch fingerprints across runs.

## Three modes

| Command | What runs |
|---|---|
| `npm run demo` | HTTP and Playwright with plain in-memory copies, no SDK calls |
| `npm run demo:sdk` | Real virtax@0.1.24 client, official virtax/testing control plane, loopback guest substitute and real HTTP over the SDK tunnel protocol |
| `node src/run.ts --virtax` | Explicit opt-in for a separately approved personal cluster, subject to the lab requirements below |

The SDK test mode starts a local gRPC service on an ephemeral port with a dummy credential and an intentionally invalid hostname. The SDK test service intercepts this client inside its own process. It simulates all machine, point and disk operations, including the readiness delay. Because the official fake boots no OS and normally echoes tunnel messages, our test handler passes those messages to a local HTTP store per simulated machine. Hooks copy only the cart data at capture time. Cleanup is checked on the fake's resource tables. The JSON manifest contains SDK call counts, never gRPC headers.

## The experiment

| Branch | Initial state | Action | Browser and API |
|---|---|---|---|
| A · control | P0, €120 | Redeem via API, capture P1, retry in Chromium | €80, defect |
| B · replay | P0, €120 | Repeat both submissions | €80, same defect |
| C · fixed | P0, €120 | Enable the guard, repeat both submissions | €100 |
| D · resume | P1, €100 | Retry only | €80 |
| E · resume fixed | P1, €100 | Enable the guard, retry only | €100 |

The store creates a random receipt **inside the application** on the first redemption. It is not written to a database. Restoring P1 must preserve that exact receipt, a total of €100 and one prior redemption. A new browser is opened on each branch. The browser session itself is never part of a VM point. This isolates server state from browser history. The guard checks whether the cart has already used this coupon. Activating it is a controlled test fixture change, not automatic bug repair.

The evidence fingerprint covers the starting price and use count, the amount after the first redemption, the retry response, the final API and UI totals and the final use count. For D and E, the starting observation is inherited. Comparisons with A and C therefore normalize only the initial pair. Durations, IDs and random receipts are checked separately or excluded. A matching fingerprint is evidence about these observations only.

## How Virtax is used

1. Create a disk from a specific Node OCI image. Start the in-memory store without a public network adapter. Seed it through a loopback bridge backed by `machine.tunnel`.
2. Run `machine.capture` and wait for a ready P0. Dispose of the source machine. For each fork, copy the frozen boot disk, wait, then use `image.point` and `machine.create`.
3. Inside A, capture P1 after the API response and before the browser retry. P1 stays available when A is deleted. Resume D and E independently from P1.
4. Close listeners, stop and remove machines, release owned disks and points, and close the client. The design keeps points only until the suite ends. Run labels help identify leftovers after abrupt interruption.

See [the lab guide](docs/LAB.md) before using the opt-in lab mode. There is no automatic cloud provisioning. The CLI fails if required lab settings are missing. The test suite includes a full SDK simulation and smaller failure-injection doubles. Node executes TypeScript by stripping annotations. TypeScript 5.9.3 checks the project with strict mode and no emit.

## Review and film

Each successful run saves five traces, ten PNGs, a manifest, an event log, a self-contained HTML report and SHA256SUMS. The trace ZIPs can be opened in an existing local Playwright trace viewer. Do not publish raw traces from a private lab without review.

With FFmpeg including libx264 and the browser available, run the commands below to regenerate the two silent 64-second videos. They use actual screenshots and results from a verified run. Both simulated modes stay visibly labeled. The contest version still needs a real lab.

```sh
node film/build.ts artifacts/RUN en
node film/build.ts artifacts/RUN fr
```

For a contest entry, record a real Virtax run and preserve evidence of the cluster lifecycle. The sample videos and test bundle are development artifacts.
