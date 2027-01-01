"""Local unit tests for planning CI storage. No SSH, network or system changes."""
from pathlib import Path
import runpy
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]
lab = runpy.run_path(str(ROOT / "tools/lab-config.py"))
choose = lab["choose_pool"]
gib = lab["GIB"]
default = lab["DEFAULT_FILE"]
extra = lab["EXTRA_FILE"]


class LabPlan(unittest.TestCase):
    def test_worker_reserve_and_margin(self):
        for free in (14, 19, 20, 23):
            with self.assertRaises(ValueError):
                choose(80 * gib, free * gib, 100 * gib)
        with self.assertRaises(ValueError):
            choose(80 * gib, 32 * gib - 1)

    def test_compact_pool(self):
        for free in range(32, 41):
            self.assertEqual(choose(80 * gib, free * gib), (default, min(free-24, 12)))

    def test_separate_disk(self):
        self.assertEqual(choose(80*gib, 24*gib, 9*gib), (extra, 8))
        self.assertEqual(choose(80*gib, 25*gib, 50*gib), (extra, 12))
        with self.assertRaises(ValueError):
            choose(80*gib, 30*gib, 9*gib-1)

    def test_large_disk_reserves_two_percent(self):
        with self.assertRaises(ValueError):
            choose(2000*gib, 43*gib, 50*gib)
        self.assertEqual(choose(2000*gib, 44*gib, 50*gib), (extra, 12))

    def test_refuse_non_ci_installer(self):
        result = subprocess.run(["bash", "tools/github-lab.sh"], env={"PATH":"/usr/bin:/bin"},
                                cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(result.returncode, 2)
        self.assertIn("Refusing installation", result.stderr)

    def test_refuse_space_preparation_on_other_hosts(self):
        for extra in ({}, {"GITHUB_ACTIONS": "true", "RUNNER_ENVIRONMENT": "self-hosted",
                           "QA_RUNNER": "github-hosted", "GITHUB_EVENT_NAME": "workflow_dispatch",
                           "GITHUB_ACTOR": "me", "GITHUB_REPOSITORY_OWNER": "me",
                           "QA_INSTALL_ON_DISPOSABLE_RUNNER": "YES"}):
            result = subprocess.run(["bash", "tools/runner-space.sh"], env={"PATH": "/usr/bin:/bin", **extra},
                                    cwd=ROOT, capture_output=True, text=True)
            self.assertEqual(result.returncode, 2)
            self.assertIn("Refusing space preparation", result.stderr)


if __name__ == "__main__":
    unittest.main()
