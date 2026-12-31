"""Tracebacks without our own frames, and plain-language hints."""

import errno
import json
import re
import sys
import traceback

import _tabflux_js as host

from . import config
from .config import HOME, PACKAGE
from .explain import explain
from .streams import flush

NOT_HERE = {
    "tkinter": "Desktop windows (tkinter) can't open inside a browser. Run this program with Python on your computer.",
    "_tkinter": "Desktop windows (tkinter) can't open inside a browser. Run this program with Python on your computer.",
    "turtle": "turtle isn't available here yet. Run this program with Python on your computer.",
    "_multiprocessing": "Browsers can't start extra processes, so multiprocessing doesn't work here.",
    "torch": "PyTorch is too large to run in a browser.",
    "tensorflow": "TensorFlow is too large to run in a browser.",
}


def _hint(error):
    text = str(error)
    if isinstance(error, ModuleNotFoundError) and error.name:
        name = error.name.partition(".")[0]
        if name in NOT_HERE:
            return NOT_HERE[name]
        if name not in sys.stdlib_module_names:
            how = (
                f"run %pip install {name} in a cell, then run this cell again"
                if config.in_notebook
                else f"run pip install {name} in the Python Shell tab, then run your program again"
            )
            return f"{name} isn't installed. If it's a library, {how}. If it's your own file, check that {name}.py is in Files."
        return f"The {name} module can't run in a browser."
    if isinstance(error, RuntimeError) and "start new thread" in text:
        return "Browsers can't start Python threads. asyncio works here and can do several waiting tasks at once."
    if isinstance(error, MemoryError) or isinstance(error, OverflowError) and "index-sized" in text:
        return "The program used all the memory it is allowed. Look for a list or string that is very large or keeps growing."
    if isinstance(error, RecursionError):
        return "A function kept calling itself. Check that it has a stopping condition that is always reached."
    if isinstance(error, OSError) and "does not support processes" in text:
        return "Browsers can't start other programs, so subprocess doesn't work here."
    if isinstance(error, OSError) and error.errno == errno.ENOSPC:
        return "Your files have reached the storage limit. Delete some in Files, or write less data."
    if type(error).__module__.partition(".")[0] in ("requests", "urllib3", "urllib") or isinstance(error, ConnectionError):
        return "Many websites refuse requests that come from a browser. The same code may work with Python on your computer."
    return None


def _trim(summary, seen):
    """Removes our own frames so that tracebacks show only the learner's code."""
    if summary is None or id(summary) in seen:
        return
    seen.add(id(summary))
    if summary.stack is not None:
        kept = [f for f in summary.stack if not f.filename.startswith(PACKAGE) and "/_pyodide/" not in f.filename]
        summary.stack = traceback.StackSummary.from_list(kept) if kept else None
    _trim(summary.__cause__, seen)
    _trim(summary.__context__, seen)
    for inner in summary.exceptions or ():
        _trim(inner, seen)


def report(error, running):
    """Shows Python's own error. The explanation goes with the result."""
    flush()
    name = type(error).__name__
    try:
        value = str(error)
        summary = traceback.TracebackException.from_exception(error)
        _trim(summary, set())
        text = "".join(summary.format())
        text = re.sub(r'File "(Cell In\[\d+\])"', r"\1", text)
    except Exception:
        value, text = "", name
    host.error(name, value, text.rstrip("\n"))
    try:
        hint, place = explain(error, text, running)
        hint = _hint(error) or hint
    except Exception:
        hint = None
    if not hint:
        return result("error")
    if place:
        return result("error", hint=hint, at={"file": place[0].removeprefix(HOME + "/"), "line": place[1]})
    return result("error", hint=hint)


def result(status, **more):
    return json.dumps({"status": status, **more})
