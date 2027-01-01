"""Generate one self-contained, manual GitHub workflow for use from a tablet.

Only explicitly named project files are included, as readable text. This
generator does not talk to GitHub. It writes the YAML to standard output.
"""
from pathlib import Path
from textwrap import indent

ROOT = Path(__file__).resolve().parents[1]
FILES = """
package.json package-lock.json
src/audit.ts src/cart.cjs src/checkpoint.ts src/evidence.ts src/local.ts
src/manual.js src/report.ts src/run.ts src/scenario.ts src/sdk-test.ts
src/style.css src/verify.ts src/virtax.ts
tools/deliver.ts tools/github-lab.sh tools/lab-config.py
film/build.ts film/paint.js
""".split()


def read(path):
    source = (ROOT / path).read_text()
    if "${{" in source or "QA_REPLAY_SOURCE_END" in source:
        raise ValueError(f"Forbidden workflow interpolation or delimiter in {path}")
    return source.rstrip("\n") + "\n"


def step(number, code):
    print(f"""      - name: Restore project files {number}
        if: inputs.live
        shell: bash
        run: |""")
    print(indent(code.rstrip(), "          "))


def generate():
    print("""# QA Replay · 0.4.0 · Standalone personal CI. Manual runs only.
# No source checkout. The live option installs Virtax on the disposable
# GitHub runner, consumes Actions quota and saves a private one-day artifact.
name: QA Replay - Virtax
"on":
  workflow_dispatch:
    inputs:
      live:
        description: Install Virtax on this disposable runner and run the live test
        type: boolean
        default: false
        required: true
permissions: {}
concurrency:
  group: qa-replay-personal
  cancel-in-progress: false
jobs:
  replay:
    if: github.event.repository.private == true && github.event.repository.owner.type == 'User' && github.actor == github.repository_owner && github.triggering_actor == github.repository_owner && github.ref_name == github.event.repository.default_branch
    runs-on: ubuntu-26.04
    timeout-minutes: 25
    steps:
      - name: Check KVM and reclaim unused SDK space on this GitHub VM
        if: inputs.live && runner.environment == 'github-hosted'
        env:
          QA_RUNNER: ${{ runner.environment }}
          QA_INSTALL_ON_DISPOSABLE_RUNNER: 'YES'
        shell: bash
        run: |
          bash <<'QA_SPACE_END'""")
    print(indent(read("tools/runner-space.sh").rstrip(), "          "))
    print("""          QA_SPACE_END
      - name: Check Linux and KVM
        shell: bash
        run: |
          set +e
          report=$(sh <<'QA_HOST_END'""")
    print(indent(read("tools/host-check.sh").rstrip(), "          "))
    print("""          QA_HOST_END
          )
          result=$?
          set -e
          printf '%s\\n' "$report"
          { echo '### QA Replay · Host checks'; echo '~~~'; printf '%s\\n' "$report"; echo '~~~'; } >> "$GITHUB_STEP_SUMMARY"
          if (( result > 1 )); then exit "$result"; fi
          if (( result == 1 )); then echo '::warning::Review CHECK items in the summary.'; fi
          python3 -I -B - --check-storage <<'QA_STORAGE_END'""")
    print(indent(read("tools/lab-config.py").rstrip(), "          "))
    print("""          QA_STORAGE_END
      - name: Select Node.js 24
        if: inputs.live
        uses: actions/setup-node@249970729cb0ef3589644e2896645e5dc5ba9c38
        with:
          node-version: '24.22.3'
          package-manager-cache: false
      - name: Prepare empty workspace
        if: inputs.live
        shell: bash
        run: mkdir src tools film""")
    n, body = 1, ""
    for path in FILES:
        chunk = f"cat >{path} <<'QA_REPLAY_SOURCE_END'\n{read(path)}QA_REPLAY_SOURCE_END\n"
        if len(chunk.encode()) > 19500:
            raise ValueError(f"Split file {path} before generating")
        if len((body + chunk).encode()) > 19500:
            step(n, body)
            n, body = n + 1, ""
        body += chunk
    step(n, body)
    print("""      - name: Restore locked dependencies
        if: inputs.live
        run: npm ci --ignore-scripts --no-audit --no-fund
      - name: Install Virtax on the disposable job VM and run real tests
        if: inputs.live && runner.environment == 'github-hosted'
        env:
          QA_RUNNER: ${{ runner.environment }}
          QA_INSTALL_ON_DISPOSABLE_RUNNER: 'YES'
        run: bash tools/github-lab.sh
      - name: Save review files privately for one day
        if: success() && inputs.live
        uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9
        with:
          name: QA-Replay-Virtax
          path: artifacts/*/review-virtax/
          if-no-files-found: error
          retention-days: 1""")


if __name__ == "__main__":
    generate()
