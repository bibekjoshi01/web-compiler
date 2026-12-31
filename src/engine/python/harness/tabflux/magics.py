"""The few notebook commands learners meet, such as %time and %matplotlib."""

import ast
import re
import time


def _timeit(code, scope):
    import timeit

    timer = timeit.Timer(code, globals=scope)
    loops, _ = timer.autorange()
    best = min(timer.repeat(3, loops)) / loops
    unit, size = next((u, s) for u, s in (("s", 1), ("ms", 1e-3), ("µs", 1e-6), ("ns", 1e-9)) if best >= s or u == "ns")
    print(f"{best / size:.3g} {unit} per loop (best of 3 runs, {loops:,} loops each)")


def expand(source, scope):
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
