"""Finds out which packages a program needs."""

import ast
import json
import os
import re
import sys

from .config import HOME


def imports(source):
    """Top-level names imported by the code and by the learner's own modules."""
    found, waiting, visited = set(), [source], set()
    while waiting:
        text = waiting.pop()
        try:
            tree = ast.parse(re.sub(r"(?m)^\s*[%!].*$", "", text))
        except (SyntaxError, ValueError, RecursionError, MemoryError):
            continue
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                names = [alias.name for alias in node.names]
            elif isinstance(node, ast.ImportFrom) and node.module and not node.level:
                names = [node.module]
            else:
                continue
            for name in names:
                top = name.partition(".")[0]
                own = [p for p in (f"{HOME}/{name.replace('.', '/')}.py", f"{HOME}/{top}.py", f"{HOME}/{top}/__init__.py") if os.path.exists(p)]
                if not own:
                    found.add(name)
                for path in own:
                    if path not in visited:
                        visited.add(path)
                        with open(path, encoding="utf-8", errors="replace") as file:
                            waiting.append(file.read())
        if ("pandas" in found or "pandas" in sys.modules) and re.search(r"\.(plot|hist|boxplot)\b", text):
            found.add("matplotlib")
    return json.dumps(sorted(name for name in found if name.partition(".")[0] != "IPython"))


def prepare_requests():
    """Some browsers report a blocked request as an empty reply with status 0."""
    import requests

    send = requests.Session.send

    def checked(self, request, **options):
        reply = send(self, request, **options)
        if reply.status_code == 0:
            raise requests.ConnectionError(f"Could not reach {request.url}")
        return reply

    requests.Session.send = checked


def pip_requests(source):
    """Package names from `pip install` lines."""
    names = []
    for line in source.split("\n"):
        match = re.match(r"\s*[%!]?\s*(?:python3?\s+-m\s+)?pip3?\s+install\s+(.+)$", line)
        if match:
            names += [word.strip("'\"") for word in match[1].split("#")[0].split() if not word.startswith("-")]
    return json.dumps(names)
