#!/usr/bin/env python3
"""Tests for the map editor's own checks in tools/ready/custom/.

python3 tools/ready/custom/test/test_checks.py
"""

import importlib
import os
import sys
import unittest

HERE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, HERE)
core = importlib.import_module("core")
custom = core.load_custom()


def reached(paths, part=None):
    return [c.name for c in custom.CHECKS if core.covered(c, paths) and part in (None, c.part)]


class CheckTests(unittest.TestCase):
    # 215 the checks ready_repo.py ran, each now in the part it belongs to
    def test_each_check_sits_in_its_part(self):
        parts = {c.name: c.part for c in custom.CHECKS}
        expected = {
            "dependencies": "lint",
            "lint": "lint",
            "format": "lint",
            "types": "lint",
            "build": "build",
            "unit tests": "unit",
            "PHP tests": "unit",
        }
        self.assertEqual(parts, expected)

    # 215 a TypeScript change runs every Node check, and no PHP
    def test_code_runs_the_node_checks(self):
        names = reached(["src/app/page.tsx"])
        self.assertEqual(names, ["dependencies", "lint", "format", "types", "build", "unit tests"])

    # 215 a server change runs PHPUnit alone
    def test_the_server_runs_php_tests(self):
        self.assertEqual(reached(["server/Site.php"]), ["PHP tests"])

    # 215 JSON is linted and typed but not handed to Prettier
    def test_json_skips_format(self):
        self.assertNotIn("format", reached(["package.json"]))
        self.assertIn("types", reached(["package.json"]))

    # 215 ready's own tests are the lint part's, so no repo check covers tools/ready/
    def test_ready_itself_runs_no_repo_check(self):
        self.assertEqual(reached(["tools/ready/custom/checks.py"]), [])

    # 215 the costly checks start only when the cheap ones passed
    def test_tests_and_build_wait(self):
        waiting = [c.name for c in custom.CHECKS if c.waits]
        self.assertEqual(waiting, ["build", "unit tests", "PHP tests"])

    # 215 the Node checks need npm and PHPUnit needs php
    def test_needs(self):
        needs = {c.name: c.needs for c in custom.CHECKS}
        self.assertEqual(needs["PHP tests"], "php")
        self.assertEqual({n for k, n in needs.items() if k != "PHP tests"}, {"npm"})


if __name__ == "__main__":
    unittest.main()
