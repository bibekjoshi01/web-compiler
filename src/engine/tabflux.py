"""Runs learner code inside the worker so that it behaves like Python on a PC."""

import ast
import asyncio
import atexit
import base64
import builtins
import codeop
import errno
import gc
import io
import json
import linecache
import os
import re
import sys
import time
import traceback
import types

import _tabflux_js as host
from pyodide.ffi import to_js

HOME = "/home/user"
HERE = __file__


# ---------------------------------------------------------------- input/output

class _Output(io.RawIOBase):
    def __init__(self, name):
        self.stream = name

    def writable(self):
        return True

    def isatty(self):
        return True

    def write(self, data):
        host.write(self.stream, to_js(bytes(data)))
        return len(data)


class _Input(io.RawIOBase):
    rest = b""

    def readable(self):
        return True

    def isatty(self):
        return True

    def readinto(self, buffer):
        if not self.rest:
            _flush()
            line = host.read_line()
            if line is None:
                return 0
            if line is False:
                raise KeyboardInterrupt
            self.rest = line.encode()
        size = min(len(buffer), len(self.rest))
        buffer[:size] = self.rest[:size]
        self.rest = self.rest[size:]
        return size


def _flush():
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.flush()
        except Exception:
            pass


def _open_streams():
    def out(name, errors):
        raw = io.BufferedWriter(_Output(name))
        return io.TextIOWrapper(raw, encoding="utf-8", errors=errors, line_buffering=True)

    sys.stdout = sys.__stdout__ = out("stdout", "surrogateescape")
    sys.stderr = sys.__stderr__ = out("stderr", "backslashreplace")
    sys.stdin = sys.__stdin__ = io.TextIOWrapper(io.BufferedReader(_Input()), encoding="utf-8")


_real_sleep = time.sleep


def sleep(seconds, /):
    """Sleeps without using the CPU, and wakes at once when Stop is pressed."""
    if not isinstance(seconds, (int, float)) or not 0 <= seconds < 1e9:
        return _real_sleep(seconds)
    _flush()
    if host.sleep(seconds * 1000):
        raise KeyboardInterrupt


def _system(command):
    if command.strip() in ("clear", "cls"):
        _flush()
        host.clear()
        return 0
    print(f"{command.split()[0] if command.split() else command}: system commands are not available in the browser", file=sys.stderr)
    return 127


def _help(*args):
    import pydoc

    pydoc.pager = pydoc.plainpager
    return pydoc.help(*args)


# --------------------------------------------------------------------- asyncio

class _Selector:
    def select(self, timeout):
        sleep(3600 if timeout is None else max(timeout, 0))
        return ()


class _Loop(asyncio.BaseEventLoop):
    """An ordinary blocking loop, so asyncio.run() works as it does on a PC."""

    def __init__(self):
        super().__init__()
        self._selector = _Selector()

    def _process_events(self, events):
        pass

    def _write_to_self(self):
        pass


class _Policy(asyncio.events._BaseDefaultEventLoopPolicy):
    _loop_factory = _Loop


_cell_loop = None


def _await(coroutine):
    global _cell_loop
    if _cell_loop is None or _cell_loop.is_closed():
        _cell_loop = _Loop()
    task = _cell_loop.create_task(coroutine)
    try:
        return _cell_loop.run_until_complete(task)
    except KeyboardInterrupt:
        task.cancel()
        raise


# ---------------------------------------------------------------------- errors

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
            where = "in a cell" if _in_notebook else "in the Shell tab"
            command = "%pip install" if _in_notebook else "pip install"
            return f"If {name} is a package, run {command} {name} {where}. If it's your own file, check that {name}.py is in Files."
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


def _trim(report, seen):
    """Removes our own frames so that tracebacks show only the learner's code."""
    if report is None or id(report) in seen:
        return
    seen.add(id(report))
    if report.stack is not None:
        kept = [f for f in report.stack if f.filename != HERE and "/_pyodide/" not in f.filename]
        report.stack = traceback.StackSummary.from_list(kept) if kept else None
    _trim(report.__cause__, seen)
    _trim(report.__context__, seen)
    for inner in report.exceptions or ():
        _trim(inner, seen)


def _report(error):
    _flush()
    name = type(error).__name__
    try:
        value = str(error)
        report = traceback.TracebackException.from_exception(error)
        _trim(report, set())
        text = "".join(report.format())
        text = re.sub(r'File "(Cell In\[\d+\])"', r"\1", text)
    except Exception:
        value, text = "", name
    host.error(name, value, text.rstrip("\n"))
    try:
        return _result("error", _hint(error))
    except Exception:
        return _result("error")


def _result(status, hint=None):
    return json.dumps({"status": status, **({"hint": hint} if hint else {})})


# --------------------------------------------------------------------- display

def show_figure(figure):
    data = io.BytesIO()
    figure.savefig(data, format="png", dpi=figure.dpi * 2, bbox_inches="tight")
    png = data.getvalue()
    # Drawn at double size for sharp screens; the width is in the PNG header.
    width = int.from_bytes(png[16:20], "big") // 2
    _emit({"image/png": base64.b64encode(png).decode(), "text/plain": repr(figure)}, {"image/png": {"width": width}})


def _emit(data, metadata=None, count=None):
    _flush()
    host.display(json.dumps(data), json.dumps(metadata or {}), count)


REPRS = {
    "text/html": "_repr_html_",
    "text/markdown": "_repr_markdown_",
    "text/latex": "_repr_latex_",
    "image/svg+xml": "_repr_svg_",
    "image/png": "_repr_png_",
    "image/jpeg": "_repr_jpeg_",
}


def _bundle(value):
    text = repr(value)
    if len(text) > 80 and type(value) in (list, tuple, dict, set, frozenset):
        import pprint

        text = pprint.pformat(value, width=79, compact=True, sort_dicts=False)
    if len(text) > 100_000:
        text = text[:100_000] + "…"
    data = {"text/plain": text}
    if not isinstance(value, type):
        for mime, method in REPRS.items():
            method = getattr(value, method, None)
            made = method() if callable(method) else None
            if isinstance(made, tuple):
                made = made[0]
            if made:
                data[mime] = base64.b64encode(made).decode() if isinstance(made, bytes) else str(made)
    return data


def _is_figure(value):
    module = sys.modules.get("matplotlib.figure")
    return module is not None and isinstance(value, module.Figure)


def display(*values, **_):
    for value in values:
        if _is_figure(value):
            show_figure(value)
        elif _in_notebook:
            _emit(_bundle(value))
        else:
            print(repr(value))


def _show_figures():
    helpers = sys.modules.get("matplotlib._pylab_helpers")
    if helpers and helpers.Gcf.get_num_fig_managers():
        sys.modules["matplotlib.pyplot"].show()


def _ipython_modules():
    """The parts of IPython.display that notebooks for learners use."""
    module = types.ModuleType("IPython.display")

    def kind(name, method):
        def init(self, data="", *_, **__):
            self.data = data

        return type(name, (), {"__init__": init, method: lambda self: self.data, "__repr__": lambda self: f"<{name} object>"})

    module.HTML = kind("HTML", "_repr_html_")
    module.Markdown = kind("Markdown", "_repr_markdown_")
    module.SVG = kind("SVG", "_repr_svg_")

    class Image:
        def __init__(self, data=None, filename=None, **_):
            if filename or isinstance(data, str):
                with open(filename or data, "rb") as file:
                    data = file.read()
            self.data = data

        def _repr_png_(self):
            return self.data if self.data[:4] == b"\x89PNG" else None

        def _repr_jpeg_(self):
            return self.data if self.data[:2] == b"\xff\xd8" else None

    def clear_output(wait=False):
        _flush()
        host.clear()

    module.Image = Image
    module.display = display
    module.clear_output = clear_output
    package = types.ModuleType("IPython")
    package.__path__ = []
    package.display = module
    package.get_ipython = lambda: None
    package.version_info = (9, 0, 0)  # matplotlib checks this.
    sys.modules["IPython"] = package
    sys.modules["IPython.display"] = module


MPL_BACKEND = """
from matplotlib._pylab_helpers import Gcf
from matplotlib.backend_bases import FigureManagerBase
from matplotlib.backends.backend_agg import FigureCanvasAgg

import tabflux


class FigureManager(FigureManagerBase):
    pass


class FigureCanvas(FigureCanvasAgg):
    manager_class = FigureManager


def show(*args, **kwargs):
    for manager in Gcf.get_all_fig_managers():
        tabflux.show_figure(manager.canvas.figure)
    Gcf.destroy_all()
"""


# --------------------------------------------------------------------- running

_in_notebook = False


def setup():
    os.makedirs(HOME, exist_ok=True)
    os.chdir(HOME)
    os.environ.update(HOME=HOME, USER="user", PYTHON_COLORS="0", TERM="xterm-256color", MPLBACKEND="module://tabflux_mpl", MPLCONFIGDIR="/tmp/matplotlib")
    sys.path[:] = [HOME, *(p for p in sys.path if p not in ("", HOME, "/home/pyodide"))]
    sys.dont_write_bytecode = True
    sys.argv = [""]
    _open_streams()
    time.sleep = sleep
    os.system = _system
    builtins.help = _help
    asyncio.events._set_event_loop_policy(_Policy())
    with open(os.path.join(os.path.dirname(HERE), "tabflux_mpl.py"), "w") as file:
        file.write(MPL_BACKEND)
    _ipython_modules()
    _new_main()


def _new_main():
    main = types.ModuleType("__main__")
    main.__builtins__ = builtins
    sys.modules["__main__"] = main
    return main.__dict__


class _Running:
    """Hides Pyodide's own event loop while learner code runs."""

    def __enter__(self):
        self.loop = asyncio._get_running_loop()
        asyncio._set_running_loop(None)

    def __exit__(self, *_):
        asyncio._set_running_loop(self.loop)


def _remember(name, source):
    """Lets tracebacks quote lines even after the program changes folder."""
    linecache.cache[name] = (len(source), None, [line + "\n" for line in source.split("\n")], name)


def _flush_open_files():
    """On a PC, files left open are saved when the program ends."""
    for item in gc.get_objects():
        if isinstance(item, (io.TextIOWrapper, io.BufferedWriter, io.BufferedRandom)):
            try:
                if not item.closed and item.writable():
                    item.flush()
            except Exception:
                pass


def run_script(source, name):
    scope = _new_main()
    scope["__file__"] = os.path.join(HOME, name)
    sys.argv = [name]
    _remember(name, source)
    try:
        with _Running():
            try:
                exec(compile(source, name, "exec", dont_inherit=True), scope)
            finally:
                atexit._run_exitfuncs()
        return _result("ok")
    except SystemExit as stop:
        if stop.code is None or stop.code == 0:
            return _result("ok")
        if not isinstance(stop.code, int):
            print(stop.code, file=sys.stderr)
        return _result("error")
    except KeyboardInterrupt:
        return _result("stopped")
    except BaseException as error:
        return _report(error)
    finally:
        _flush()
        _flush_open_files()


_shell_lines = []
_shell_compile = codeop.CommandCompiler()


def run_shell(line):
    _shell_lines.append(line)
    source = "\n".join(_shell_lines)
    try:
        code = _shell_compile(source, "<shell>", "single")
        if code is None:
            return _result("more")
        _shell_lines.clear()
        _remember("<shell>", source)
        with _Running():
            exec(code, sys.modules["__main__"].__dict__)
        return _result("ok")
    except SystemExit:
        return _result("ok")
    except KeyboardInterrupt:
        _shell_lines.clear()
        return _result("stopped")
    except BaseException as error:
        _shell_lines.clear()
        return _report(error)
    finally:
        _flush()
        _flush_open_files()


def _timeit(code, scope):
    import timeit

    timer = timeit.Timer(code, globals=scope)
    loops, _ = timer.autorange()
    best = min(timer.repeat(3, loops)) / loops
    unit, size = next((u, s) for u, s in (("s", 1), ("ms", 1e-3), ("µs", 1e-6), ("ns", 1e-9)) if best >= s or u == "ns")
    print(f"{best / size:.3g} {unit} per loop (best of 3 runs, {loops:,} loops each)")


def _magics(source, scope):
    """Supports the few notebook commands learners meet. Returns (source, timed)."""
    lines = source.split("\n")
    first = next((i for i, line in enumerate(lines) if line.strip()), 0)
    timed = False
    if lines[first].strip() == "%%time":
        lines[first] = ""
        timed = True
    elif lines[first].startswith("%%"):
        raise SyntaxError(f"{lines[first].split()[0]} is not supported here")
    # Lines inside strings and brackets are not commands, so only touch the
    # source when it is not already valid Python.
    try:
        ast.parse("\n".join(lines), mode="exec")
        return "\n".join(lines), timed
    except SyntaxError:
        pass
    for i, line in enumerate(lines):
        match = re.match(r"(\s*)([%!])(\w+)\s*(.*)$", line)
        if not match:
            continue
        indent, mark, name, rest = match.groups()
        if name == "matplotlib" or name == "pip":  # Packages were installed before this ran.
            lines[i] = indent + "pass"
        elif mark == "%" and name == "time":
            scope["__time__"] = _time_line
            lines[i] = f"{indent}__time__({rest!r}, globals())"
        elif mark == "%" and name == "timeit":
            scope["__timeit__"] = _timeit
            lines[i] = f"{indent}__timeit__({rest!r}, globals())"
        elif name == "pwd":
            lines[i] = indent + "print(__import__('os').getcwd())"
        elif name == "ls":
            lines[i] = indent + "print(*sorted(__import__('os').listdir()), sep='\\n')"
        else:
            what = "System commands like" if mark == "!" else "The notebook command"
            raise SyntaxError(f"{what} {mark}{name} can't be used here", ("Cell", i + 1, 1, line))
    return "\n".join(lines), timed


def _time_line(code, scope):
    began = time.perf_counter()
    exec(compile(code, "<time>", "single"), scope)
    print(f"Time: {time.perf_counter() - began:.3g} s")


def _run_code(tree, name, kind, scope):
    code = compile(tree, name, kind, flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT, dont_inherit=True)
    value = eval(code, scope)
    if code.co_flags & 0x80:  # CO_COROUTINE: the cell uses await.
        value = _await(value)
    return value


def run_cell(source, count):
    global _in_notebook
    _in_notebook = True
    scope = sys.modules["__main__"].__dict__
    scope["display"] = display
    name = f"Cell In[{count}]"
    try:
        with _Running():
            began = time.perf_counter()
            source, timed = _magics(source, scope)
            _remember(name, source)
            tree = compile(source, name, "exec", flags=ast.PyCF_ONLY_AST | ast.PyCF_ALLOW_TOP_LEVEL_AWAIT, dont_inherit=True)
            last = tree.body.pop() if tree.body and isinstance(tree.body[-1], ast.Expr) else None
            if tree.body:
                _run_code(tree, name, "exec", scope)
            if last is not None:
                value = _run_code(ast.Expression(last.value), name, "eval", scope)
                if value is not None and not source.rstrip().endswith(";"):
                    scope["_"] = value
                    if not _is_figure(value):  # Open figures are drawn below.
                        _emit(_bundle(value), None, count)
            _show_figures()
            if timed:
                print(f"Time: {time.perf_counter() - began:.3g} s")
        return _result("ok")
    except KeyboardInterrupt:
        return _result("stopped")
    except BaseException as error:
        return _report(error)
    finally:
        _flush()


# -------------------------------------------------------------------- packages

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
