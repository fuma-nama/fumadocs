import unittest

import griffe
from fumapy.mksource import parse_module


class ParseModuleTest(unittest.TestCase):
    def test_builtin_module_can_be_documented_without_a_source_file(self) -> None:
        module = parse_module(griffe.load("sys", docstring_parser="google"))

        self.assertEqual(module["name"], "sys")
        self.assertIsNone(module["filepath"])
        self.assertIn("getrecursionlimit", module["functions"])
        self.assertEqual(module["functions"]["getrecursionlimit"]["source"], "")
