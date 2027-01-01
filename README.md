# Virtax QA Replay

**Can you reproduce a checkout failure by replaying only the last click?**

A customer uses a €20 coupon on a €120 cart. A retry applies it again and takes the total down to €80. QA Replay compares the entire failure with a retry from the instant before that click. It then tests the same fix in both situations. The storefront is synthetic and the defect is intentional.

[Guide français](docs/FR.md) · [Real lab instructions](docs/LAB.md) · [Experiment and limits](docs/HACKATHON.md) · [Virtax](https://github.com/boxd-sh/virtax)

**Passed on Virtax 0.1.24 with KVM · 1 January 2027.** Two live captures, five independent restores and five matching API and browser totals. Restoring the transaction immediately before the retry reproduced the €80 bug. Enabling the guard at that same point kept the total at €100. After cleanup the cluster listed zero machines, disks or points with this run's label.

[Watch the 64-second demo](docs/live/QA-Replay-virtax-en.mp4) · [Vidéo française](docs/live/QA-Replay-virtax-fr.mp4) · [Offline report](docs/live/report.html) · [Live manifest](docs/live/manifest.json) · [Run record](docs/HACKATHON.md#live-run)

Download the MP4 or HTML file to open it outside GitHub. From a checkout with Node.js 24.12 or later, run `node tools/verify-review.ts --review docs/live` to check the saved evidence offline. No package installation, credentials or VM access are needed for this check.

![Live Virtax run showing two points, five distinct disks and machines, and the same visit in A, D and E](docs/live-example.png)

## Run the experiment

Use Node.js 24.12 or later and Chromium. This project was tested with Node 24.22.3, Playwright 1.62.1 and virtax 0.1.24. In a personal development directory with permission to install project dependencies, run the following.

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
npm run demo:sdk
```

Set `QA_CHROMIUM` to an existing Chrome or Chromium executable if needed. The fallback is `/usr/bin/chromium`, then Playwright's browser. The lockfile covers npm packages. It does not install a system browser.

Open the printed `artifacts/<id>/rapport.html` in a browser. Select A, B and C to compare screenshots, then switch between **Avant le clic** and **Après le clic** for D and E. **Essayer le bug** runs the coupon logic in the browser independently of the recorded results. The report works offline and its main controls also work with JavaScript disabled.

| Command | Effect |
|---|---|
| `npm run demo` | Tests the HTTP store using in-process copies of the cart |
| `npm run demo:sdk` | Exercises the real TypeScript SDK and simulated control plane, including disk and point APIs |
| `npm run repeat:sdk` | Runs five fresh SDK suites and compares all fingerprints |
| `node src/verify.ts artifacts/<id>` | Checks the exported evidence using only Node |
| `node tools/verify-review.ts --review <folder>` | Checks an extracted live Actions artifact, including the hashes of both videos |
| `node tools/verify-review.ts --manifest <file.json>` | Checks a live manifest against the store, scenario, observations, lineage and cleanup rules |
| `npm run deliver:sdk` | Reproduces the simulation and renders two labelled 64-second videos |
| `npm run deliver:lab` | Creates temporary resources in an explicitly configured personal Virtax cluster, verifies cleanup and renders both videos |

The review checks need only Node.js. They expect a live run unless the last argument is explicitly `sdk-test`. A manifest alone cannot verify the video files or replace the original traces.

The video commands also require FFmpeg with libx264 and ffprobe. Pass a verified run ID as in `npm run deliver:lab -- <id>` to render again without accessing any cluster. The render command rejects a run from a different backend.

## What Virtax does

1. **P0.** The runner creates a disk from a Node OCI image pinned by digest. It launches an in-memory HTTP store without a public network adapter, seeds the cart over `machine.tunnel`, captures the running machine and waits for a ready point.
2. **A, B and C.** Each branch copies the frozen boot disk with `disk.copy`, waits for readiness, builds an image with `image.point` and starts a distinct machine. A fresh Playwright context makes an API request and then submits the same coupon through the UI.
3. **P1.** Only A captures the store between the two submissions. The original guest is gone by the time the test starts D and E. Both resume that point, read the first receipt and retry without repeating the original POST.
4. **Cleanup.** The adapter stops each machine, releases owned disks and points and checks the cluster again for objects with this run's label. A leftover, a divergent continuation or an inconsistent report fails verification.

| Branch | Start | Action | Expected API and UI |
|---|---|---|---|
| A | P0 · €120 | Redeem, save P1, retry | €80 · defect |
| B | P0 · €120 | Repeat both submissions | €80 · defect reproduced |
| C | P0 · €120 | Enable the guard, redeem, retry | €100 |
| D | P1 · €100 | Retry only | €80 |
| E | P1 · €100 | Enable the guard, retry only | €100 |

**Why the visit matters.** A VM checkpoint can duplicate a random number generator's state. The runner creates a fresh visit ID outside the guest after P0 and sends it only on each full branch's first POST. The store creates its own receipt. A, D and E must agree on both values, while A, B and C must have different visits. No browser session is included in a point.

## What is new

Built during the Virtax Holiday Hackathon with Codex assistance. Original work includes the storefront, the two-point experiment, the private TCP relay, an SDK test harness, the dual visit and receipt check, lifecycle auditing, the verifier, the offline touch report and the bilingual video renderer. The dependency list and locked versions are in `package.json` and `package-lock.json`.

A successful run produces a manifest, five JSONL records, five Playwright traces, ten PNGs, a self-contained HTML report and checksums for those 18 files. Treat traces as private. The video renderer uses only a verified run and its screenshots. Checksums detect changes to files relative to the list. They cannot authenticate the producer.

For a real run, see the [personal lab guide](docs/LAB.md). No command silently switches to a simulated backend. No installation, publishing or upload starts when this repository is opened.
