"""print(), input(), sleep and the few system calls that work in a browser."""

import io
import sys
import time

import _tabflux_js as host
from pyodide.ffi import to_js


class Output(io.RawIOBase):
    def __init__(self, name):
        self.stream = name

    def writable(self):
        return True

    def isatty(self):
        return True

    def write(self, data):
        host.write(self.stream, to_js(bytes(data)))
        return len(data)


class Input(io.RawIOBase):
    rest = b""

    def readable(self):
        return True

    def isatty(self):
        return True

    def readinto(self, buffer):
        if not self.rest:
            flush()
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


def flush():
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.flush()
        except Exception:
            pass


def open_streams():
    def out(name, errors):
        raw = io.BufferedWriter(Output(name))
        return io.TextIOWrapper(raw, encoding="utf-8", errors=errors, line_buffering=True)

    sys.stdout = sys.__stdout__ = out("stdout", "surrogateescape")
    sys.stderr = sys.__stderr__ = out("stderr", "backslashreplace")
    sys.stdin = sys.__stdin__ = io.TextIOWrapper(io.BufferedReader(Input()), encoding="utf-8")


_real_sleep = time.sleep


def sleep(seconds, /):
    """Sleeps without using the CPU, and wakes at once when Stop is pressed."""
    if not isinstance(seconds, (int, float)) or not 0 <= seconds < 1e9:
        return _real_sleep(seconds)
    flush()
    if host.sleep(seconds * 1000):
        raise KeyboardInterrupt


def system(command):
    if command.strip() in ("clear", "cls"):
        flush()
        host.clear()
        return 0
    print(f"{command.split()[0] if command.split() else command}: system commands are not available in the browser", file=sys.stderr)
    return 127


def show_help(*args):
    import pydoc

    pydoc.pager = pydoc.plainpager
    return pydoc.help(*args)
