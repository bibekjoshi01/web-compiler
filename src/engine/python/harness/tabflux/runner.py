"""Runs scripts, shell lines and notebook cells."""

import ast
import asyncio
import atexit
import builtins
import codeop
import gc
import io
import linecache
import os
import sys
import time
import types

from . import config, magics
from .config import HOME
from .display import bundle, display, emit, install_ipython, is_figure, show_figures
from .errors import report, result
from .event_loop import Policy, run_coroutine
from .streams import flush, open_streams, show_help, sleep, system


def setup():
    os.makedirs(HOME, exist_ok=True)
    os.chdir(HOME)
    os.environ.update(HOME=HOME, USER="user", PYTHON_COLORS="0", TERM="xterm-256color", MPLBACKEND="module://tabflux.matplotlib_backend", MPLCONFIGDIR="/tmp/matplotlib")
    sys.path[:] = [HOME, *(p for p in sys.path if p not in ("", HOME, "/home/pyodide"))]
    sys.dont_write_bytecode = True
    sys.argv = [""]
    open_streams()
    time.sleep = sleep
    os.system = system
    builtins.help = show_help
    asyncio.events._set_event_loop_policy(Policy())
    install_ipython()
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


def remember(name, source):
    """Lets tracebacks quote lines even after the program changes folder."""
    linecache.cache[name] = (len(source), None, [line + "\n" for line in source.split("\n")], name)


def flush_open_files():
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
    sys.path[0] = os.path.dirname(scope["__file__"])  # Imports look beside the program first.
    remember(name, source)
    try:
        with _Running():
            try:
                exec(compile(source, name, "exec", dont_inherit=True), scope)
            finally:
                atexit._run_exitfuncs()
        return result("ok")
    except SystemExit as stop:
        if stop.code is None or stop.code == 0:
            return result("ok")
        if not isinstance(stop.code, int):
            print(stop.code, file=sys.stderr)
        return result("error")
    except KeyboardInterrupt:
        return result("stopped")
    except BaseException as error:
        return report(error, name)
    finally:
        flush()
        flush_open_files()


_shell_lines = []
_shell_compile = codeop.CommandCompiler()


def run_shell(line):
    _shell_lines.append(line)
    source = "\n".join(_shell_lines)
    try:
        code = _shell_compile(source, "<shell>", "single")
        if code is None:
            return result("more")
        _shell_lines.clear()
        remember("<shell>", source)
        with _Running():
            exec(code, sys.modules["__main__"].__dict__)
        return result("ok")
    except SystemExit:
        return result("ok")
    except KeyboardInterrupt:
        _shell_lines.clear()
        return result("stopped")
    except BaseException as error:
        _shell_lines.clear()
        return report(error, "<shell>")
    finally:
        flush()
        flush_open_files()


def _run_code(tree, name, kind, scope):
    code = compile(tree, name, kind, flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT, dont_inherit=True)
    value = eval(code, scope)
    if code.co_flags & 0x80:  # CO_COROUTINE: the cell uses await.
        value = run_coroutine(value)
    return value


def run_cell(source, count):
    config.in_notebook = True
    scope = sys.modules["__main__"].__dict__
    scope["display"] = display
    name = f"Cell In[{count}]"
    try:
        with _Running():
            began = time.perf_counter()
            source, timed = magics.expand(source, scope)
            remember(name, source)
            tree = compile(source, name, "exec", flags=ast.PyCF_ONLY_AST | ast.PyCF_ALLOW_TOP_LEVEL_AWAIT, dont_inherit=True)
            last = tree.body.pop() if tree.body and isinstance(tree.body[-1], ast.Expr) else None
            if tree.body:
                _run_code(tree, name, "exec", scope)
            if last is not None:
                value = _run_code(ast.Expression(last.value), name, "eval", scope)
                if value is not None and not source.rstrip().endswith(";"):
                    scope["_"] = value
                    if not is_figure(value):  # Open figures are drawn below.
                        emit(bundle(value), None, count)
            show_figures()
            if timed:
                print(f"Time: {time.perf_counter() - began:.3g} s")
        return result("ok")
    except KeyboardInterrupt:
        return result("stopped")
    except BaseException as error:
        return report(error, name)
    finally:
        flush()
