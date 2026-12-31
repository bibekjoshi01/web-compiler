"""Explains common beginner errors in plain words.

A rule speaks only when it is sure of the cause. A wrong explanation is worse than none, so
rules look at the exact expression that failed and at real values, without running any code.
"""

import ast
import builtins
import difflib
import errno
import linecache
import os
import re
import sys
import types

from . import config
from .config import HOME, PACKAGE
from .explain_syntax import explain_syntax

NUMBERS = ("int", "float")
KINDS = {
    "int": "a number", "float": "a number", "complex": "a number", "str": "text", "bool": "True or False",
    "list": "a list", "tuple": "a tuple", "dict": "a dictionary", "set": "a set", "module": "a module", "function": "a function",
    "builtin_function_or_method": "a function", "method": "a function", "range": "a range", "type": "a class",
}
CONTAINERS = (list, tuple, str, dict)
GIVES_NOTHING = {"sort", "append", "extend", "insert", "reverse", "remove", "clear", "update", "add"}
OTHER_LANGUAGES = {
    ("list", "push"): "append", ("list", "add"): "append", ("set", "append"): "add",
    ("str", "toUpperCase"): "upper", ("str", "toLowerCase"): "lower", ("str", "trim"): "strip",
}


class Unknown(Exception):
    """The rule cannot be sure."""


def is_learners(filename):
    return filename == "<shell>" or filename.startswith(HOME + "/") or filename[:1] not in "/<"


def code(text):
    """Formats code inside a sentence."""
    text = " ".join(str(text).split()).replace("`", "'")
    return f"`{text if len(text) <= 40 else text[:39] + '…'}`"


def here(filename, line, running):
    """How a sentence about a line starts."""
    if filename == "<shell>":
        return "This line"
    if filename == running:
        return f"Line {line}"
    cell = re.fullmatch(r"Cell In\[(\d+)\]", filename)
    return f"Line {line} of cell [{cell[1]}]" if cell else f"Line {line} of {filename.removeprefix(HOME + '/')}"


def frames(error):
    """The program's own steps, without ours. Pairs of traceback entry and line."""
    steps, tb = [], error.__traceback__
    while tb:
        filename = tb.tb_frame.f_code.co_filename
        if not filename.startswith(PACKAGE) and "/_pyodide/" not in filename:
            steps.append(tb)
        tb = tb.tb_next
    return steps


class Place:
    """The expression that failed, with the variables of that moment."""

    def __init__(self, tb, running):
        frame = tb.tb_frame
        self.file, self.line, self.function = frame.f_code.co_filename, tb.tb_lineno, frame.f_code.co_name
        self.locals, self.globals = frame.f_locals, frame.f_globals
        self.here = here(self.file, self.line, running)
        self.source = "".join(linecache.getlines(self.file))
        try:
            self.tree = ast.parse(self.source)
        except (SyntaxError, ValueError):
            self.tree = ast.Module([], [])
        line, end_line, column, end_column = list(frame.f_code.co_positions())[tb.tb_lasti // 2]
        self.nodes = [n for n in ast.walk(self.tree)
                      if getattr(n, "lineno", None) == line and (n.end_lineno, n.col_offset, n.end_col_offset) == (end_line, column, end_column)]

    def node(self, *kinds):
        return next((n for n in self.nodes if isinstance(n, kinds)), None)

    def need(self, *kinds):
        node = self.node(*kinds)
        if node is None:
            raise Unknown
        return node

    def text(self, node):
        found = ast.get_source_segment(self.source, node)
        if not found:
            raise Unknown
        return found

    def show(self, node):
        return code(self.text(node))

    def value(self, node):
        """Works out simple expressions. Never calls the program's code."""
        if isinstance(node, ast.Constant):
            return node.value
        if isinstance(node, ast.Name):
            for scope in (self.locals, self.globals, vars(builtins)):
                if node.id in scope:
                    return scope[node.id]
        elif isinstance(node, ast.Subscript):
            holder, key = self.value(node.value), self.value(node.slice)
            if type(holder) in CONTAINERS and type(key) in (int, str):
                try:
                    return holder[key]
                except (LookupError, TypeError):
                    raise Unknown from None
        elif isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
            number = self.value(node.operand)
            if type(number) in (int, float):
                return -number
        elif isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Add, ast.Sub)):
            left, right = self.value(node.left), self.value(node.right)
            if type(left) is type(right) is int:
                return left + right if isinstance(node.op, ast.Add) else left - right
        elif isinstance(node, ast.Call) and len(node.args) == 1 and not node.keywords and self.value(node.func) is len:
            thing = self.value(node.args[0])
            if type(thing) in CONTAINERS:
                return len(thing)
        raise Unknown

    def scope(self):
        """The function that failed, or the whole file."""
        for node in ast.walk(self.tree):
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name == self.function and node.lineno <= self.line <= node.end_lineno:
                return node
        return self.tree

    def assignments(self, name):
        """The statements that give a variable its value, in the place that failed."""
        found = []
        for node in own_nodes(self.scope()):
            targets = node.targets if isinstance(node, ast.Assign) else [node.target] if isinstance(node, (ast.AnnAssign, ast.For)) else []
            if any(isinstance(n, ast.Name) and n.id == name for t in targets for n in ast.walk(t)):
                found.append(node)
        return sorted(found, key=lambda n: n.lineno)

    def only_value(self, name):
        """The statement that gave a variable its value, if that is certain."""
        scope, found = self.scope(), self.assignments(name)
        if any(isinstance(n, ast.AugAssign) and isinstance(n.target, ast.Name) and n.target.id == name for n in own_nodes(scope)):
            return None
        if len(found) > 1:
            # The last one before the error, if it always runs and no later one can come first in a loop.
            if found[-1].lineno >= self.line or found[-1] not in scope.body:
                return None
        return found[-1] if found and isinstance(found[-1], ast.Assign) and isinstance(found[-1].targets[0], ast.Name) else None

    def from_input(self, node):
        if isinstance(node, ast.Name) and (setter := self.only_value(node.id)):
            node = setter.value
        return isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == "input"


def own_nodes(scope):
    """Everything in a function or file, except what is inside its functions and classes."""
    waiting = list(ast.iter_child_nodes(scope))
    while waiting:
        node = waiting.pop()
        yield node
        if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Lambda)):
            waiting.extend(ast.iter_child_nodes(node))


def kind(name):
    return KINDS.get(name, f"a {code(name)}")


def closest(word, choices):
    """The choice that was probably meant."""
    choices = [c for c in list(choices)[:2000] if isinstance(c, str)]
    same = [c for c in choices if c.lower() == word.lower()]
    return next(iter(same or difflib.get_close_matches(word, choices, 1, 0.75)), None)


def suggestion(name, text):
    """Python's own suggestion, unless it is far from what was typed."""
    found = re.search(r"Did you mean: '\.?(\w+)'", text)
    return closest(name, [found[1]]) if found else None


def why_none(at, node):
    """Why an expression is None, when the program shows it."""
    if isinstance(node, ast.Constant):
        return None
    start = f"{at.here} uses {at.show(node)}, but it is `None`, which means it has no value."
    call, where = node, ""
    if isinstance(node, ast.Name) and (setter := at.only_value(node.id)):
        call, where = setter.value, f" on line {setter.lineno}"
    if isinstance(call, ast.Call):
        if isinstance(call.func, ast.Attribute) and call.func.attr in GIVES_NOTHING:
            name = call.func.attr
            if not isinstance(call.func.value, ast.Name):
                return f"{start} `{name}()`{where} gives nothing back. Give the value a name first, then use `{name}()` on a line of its own."
            return f"{start} `{name}()`{where} changes {at.show(call.func.value)} itself and gives nothing back. Use {at.show(call.func.value)} after it instead."
        if isinstance(call.func, ast.Name):
            name = call.func.id
            if name == "print":
                return f"{start} `print()`{where} shows a value on the screen and gives nothing back."
            made = [n for n in ast.walk(at.tree) if isinstance(n, ast.FunctionDef) and n.name == name]
            if len(made) == 1 and not any(isinstance(n, ast.Return) and n.value for n in own_nodes(made[0])):
                return f"{start} It comes from `{name}()`{where}, which has no `return`, so it gives nothing back."
    return f"{start} Look at where it gets its value."


# One rule for each kind of error. Each returns a sentence, or None.

def name_error(at, error, text):
    unset = re.match(r"cannot access local variable '(\w+)'", str(error))
    name = unset[1] if unset else error.name
    if not name:
        return None
    before = at.assignments(name)
    gone = any(isinstance(n, ast.Name) and n.id == name and isinstance(n.ctx, ast.Del) or isinstance(n, ast.ExceptHandler) and n.name == name
               for n in ast.walk(at.tree))
    if gone:
        return None
    if isinstance(error, UnboundLocalError):
        if name in at.globals:
            return (f"{at.here} uses `{name}` before it has a value. Because `{at.function}()` sets `{name}`, Python treats it as a new variable there, "
                    f"separate from the `{name}` outside. Pass the outside one in as a parameter.")
    elif name.lower() in ("true", "false", "none", "null"):
        right = "None" if name.lower() == "null" else name.capitalize()
        return f"{at.here} uses `{name}`, but Python writes it as `{right}`."
    if not unset and not str(error).startswith("name '"):
        return None
    changed = [n.lineno for n in own_nodes(at.scope()) if isinstance(n, ast.AugAssign) and isinstance(n.target, ast.Name) and n.target.id == name]
    if at.line in changed:
        return f"{at.here} changes `{name}` before it has a value. Give it one first, such as `{name} = 0`."
    if changed and not before:
        return f"{at.here} uses `{name}`, but it has no value yet. Give it one first, such as `{name} = 0`."
    if before:
        first = before[0].lineno
        if first > at.line:
            return f"{at.here} uses `{name}` before giving it a value. That happens later, on line {first}."
        if first < at.line:
            return f"{at.here} uses `{name}`, but it has no value yet. Line {first} would set it, but that line did not run. It may be inside an `if` or a loop."
        return f"{at.here} uses `{name}` to work out its own value, but it has no value yet. Give it one first, such as `{name} = 0`."
    if unset:
        return None
    if re.search(rf"(?:Did|did) you forget to import '{re.escape(name)}'", text):
        return f"{at.here} uses `{name}` without importing it. Add `import {name}` at the top."
    if meant := suggestion(name, text):
        return f"{at.here} uses `{name}`, but nothing has that name. Did you mean `{meant}`?"
    for made in ast.walk(at.tree):
        if isinstance(made, ast.FunctionDef) and any(isinstance(n, ast.Name) and n.id == name and isinstance(n.ctx, ast.Store) for n in own_nodes(made)):
            return f"{at.here} uses `{name}`, but that name exists only inside `{made.name}()`. Use `return` to give its value back."
    if config.in_notebook:
        return f"{at.here} uses `{name}`, but nothing has that name yet. If another cell creates it, run that cell first."
    return f"{at.here} uses `{name}`, but nothing has that name yet. Check the spelling, or put quotes around it if it is meant to be text."


def to_number(at, node):
    if isinstance(node, ast.Constant) and not str(node.value).strip().isdigit():
        raise Unknown  # Text such as "abc" was never meant as a number.
    if at.from_input(node):
        return f"`input()` always gives text. Turn it into a number with `int(…)` around the `input(…)`."
    return f"Turn it into a number with `int({at.text(node)})`." if len(at.text(node)) < 30 else "Turn it into a number with `int(…)`."


def mixed_types(at, left_type, right_type, operator):
    """Calculations and comparisons between values that do not go together."""
    node = at.need(ast.BinOp, ast.AugAssign, ast.Compare)
    if isinstance(node, ast.BinOp):
        left, right = node.left, node.right
    elif isinstance(node, ast.AugAssign):
        left, right = node.target, node.value
    elif len(node.comparators) == 1:
        left, right = node.left, node.comparators[0]
    else:
        return None
    if "NoneType" in (left_type, right_type):
        return why_none(at, left if left_type == "NoneType" else right)
    comparing = isinstance(node, ast.Compare)
    types_ = {left_type, right_type}
    if "str" in types_ and types_ & set(NUMBERS):
        words, number = (left, right) if left_type == "str" else (right, left)
        if comparing:
            return f"{at.here} compares text with a number: {at.show(words)} is text. {to_number(at, words)}"
        if operator == "+" and not at.from_input(words):
            as_text = f"`str({at.text(number)})`" if len(at.text(number)) < 30 else "`str(…)`"
            if any(isinstance(n, ast.Constant) and isinstance(n.value, str) for n in ast.walk(words)):
                return f"{at.here} joins text and a number with `+`: {at.show(number)} is a number. Turn it into text with {as_text}."
            as_number = f"`int({at.text(words)})`" if len(at.text(words)) < 30 else "`int(…)`"
            return f"{at.here} uses `+` with text and a number: {at.show(words)} is text and {at.show(number)} is a number. Use {as_number} to add them, or {as_text} to join them."
        return f"{at.here} uses text in a calculation: {at.show(words)} is text. {to_number(at, words)}"
    if types_ == {"str"} and not comparing and operator != "+":
        words = next((n for n in (left, right) if at.from_input(n)), left)
        return f"{at.here} uses text in a calculation: {at.show(words)} is text. {to_number(at, words)}"
    if operator == "+" and left_type == "list" and right_type != "list" and isinstance(left, ast.Name):
        return f"{at.here} adds {kind(right_type)} to a list with `+`, which only joins two lists. Use `{left.id}.append({at.text(right)})`."
    return None


def call_error(at, message):
    node = at.need(ast.Call)
    name = node.func.id if isinstance(node.func, ast.Name) else node.func.attr if isinstance(node.func, ast.Attribute) else None
    called, _, rest = message.partition("() ")
    try:
        target = at.value(node.func)
    except Unknown:
        target = None
    # A library may have made the call, for example sorted(key=…).
    if name is None or called.split(".")[-1] != name and not (isinstance(target, type) and called.endswith(".__init__")):
        return None
    if missing := re.match(r"missing \d+ required (?:positional|keyword-only) arguments?: (.+)", rest):
        wanted = re.findall(r"'(\w+)'", missing[1])
        return f"{at.here} calls `{name}()` without a value for {join(wanted, 'and')}. Put {'it' if len(wanted) == 1 else 'them'} between the brackets."
    if unknown := re.match(r"got an unexpected keyword argument '(\w+)'", rest):
        return f"{at.here} gives `{name}()` a value called `{unknown[1]}`, but it has no parameter with that name."
    counts = re.fullmatch(r"takes (\d+) positional arguments? but (\d+) (?:was|were) given", rest)
    if not counts or any(isinstance(n, ast.Starred) for n in node.args):
        return None
    own = "__init__" if called.endswith(".__init__") else name
    if any(isinstance(n, ast.FunctionDef) and n.name == own and n.args.kwonlyargs for n in ast.walk(at.tree)):
        return None  # Some values must be given by name, which the counts do not show.
    given = len(node.args)
    takes = int(counts[1]) - (int(counts[2]) - given)  # Python also counts the `self` that it passes along.
    if takes < 0:
        return f"{at.here} calls `{name}()`, which belongs to a class, so its first parameter must be `self`: `def {called.split('.')[-1]}(self):`."
    takes_text = "takes no values" if not takes else f"takes only {takes}"
    return f"{at.here} gives `{name}()` {given} value{'s' * (given != 1)}, but it {takes_text}. Check its `def` line."


def join(names, word):
    names = [f"`{n}`" for n in names]
    return names[0] if len(names) == 1 else f"{', '.join(names[:-1])} {word} {names[-1]}"


def not_callable(at, type_name):
    function = at.need(ast.Call).func
    if type_name == "NoneType":
        return why_none(at, function)
    shown = at.show(function)
    if isinstance(function, ast.Name):
        if hasattr(builtins, function.id):
            lines = [n.lineno for n in ast.walk(at.tree) if isinstance(n, ast.Name) and n.id == function.id and isinstance(n.ctx, ast.Store)]
            because = f" since line {min(lines)}" if lines else ""
            return f"{at.here} calls `{function.id}()`, but `{function.id}` is {kind(type_name)}{because}, not Python's function any more. Give your variable another name."
        if type_name in ("list", "tuple", "dict"):
            return f"{at.here} uses round brackets after {shown}, which is {kind(type_name)}. Use square brackets to get an item: `{function.id}[…]`."
        if type_name == "module":
            return f"{at.here} calls {shown}, but it is a module, not a function. Call something inside it: `{function.id}.name()`."
    if type_name in NUMBERS:
        return f"{at.here} puts brackets right after {shown}, which is a number. To multiply, use `*`."
    return f"{at.here} calls {shown}, but it is {kind(type_name)}, not a function." if type_name in KINDS else None


def type_error(at, error, text):
    message = str(error)

    def match(pattern):
        return re.fullmatch(pattern, message)

    if m := match(r'can only concatenate (\w+) \(not "(\w+)"\) to \w+'):
        return mixed_types(at, m[1], m[2], "+")
    if m := match(r"unsupported operand type\(s\) for (\S+?)=?(?: or pow\(\))?: '(\w+)' and '(\w+)'"):
        return mixed_types(at, m[2], m[3], m[1])
    if m := match(r"'[<>]=?' not supported between instances of '(\w+)' and '(\w+)'"):
        return mixed_types(at, m[1], m[2], "<")
    if match(r"can't multiply sequence by non-int of type 'str'"):
        return mixed_types(at, "str", "str", "*")
    if m := match(r"'(\w+)' object is not callable(?:\. Did you mean: .*)?"):
        return not_callable(at, m[1])
    if m := match(r"input expected at most 1 argument, got \d+"):
        return f"{at.here} gives `input()` several values, but it takes only one text. Join them with an f-string: `input(f\"…\")`."
    if "() " in message and re.search(r"argument|parameter", message) and not message.startswith(("int()", "float()")):
        return call_error(at, message)
    if m := match(r"'(\w+)' object is not iterable"):
        if m[1] == "NoneType":
            node = next((n for n in at.nodes if isinstance(n, (ast.Name, ast.Call)) and is_looped(at, n)), None)
            return why_none(at, node) if node else None
        node = next((n for n in at.nodes if isinstance(n, ast.expr) and is_looped(at, n)), None)
        if node and m[1] == "int":
            return f"{at.here} loops over {at.show(node)}, which is one number. To count, use `range({at.text(node)})`."
        return None
    if m := match(r"'(\w+)' object is not subscriptable"):
        holder = at.need(ast.Subscript).value
        if m[1] == "NoneType":
            return why_none(at, holder)
        if m[1] in ("function", "method", "builtin_function_or_method"):
            return f"{at.here} uses square brackets after {at.show(holder)}, which is a function. Use round brackets to call it."
        return f"{at.here} uses {at.show(holder)} as if it had items, but it is {kind(m[1])}." if m[1] in NUMBERS else None
    if m := match(r"'(str|tuple)' object does not support item assignment"):
        what = at.show(at.need(ast.Subscript).value)
        if m[1] == "str":
            return f"{at.here} changes part of {what}, but text can't be changed. Make a new text instead, for example with `replace()`."
        return f"{at.here} changes an item of {what}, but a tuple can't be changed. Use a list, with square brackets, instead."
    if m := match(r"(?:list|tuple|string) indices must be integers(?: or slices)?, not '?(str|float)'?"):
        index = at.need(ast.Subscript).slice
        if m[1] == "float":
            return f"{at.here} uses {at.show(index)} as a position, but it is a decimal number. Positions are whole numbers. Use `//` instead of `/`, or `int()`."
        return f"{at.here} uses {at.show(index)} as a position, but it is text. Positions are whole numbers, starting at 0."
    if m := match(r"'(str|float)' object cannot be interpreted as an integer"):
        call = at.need(ast.Call)
        if not isinstance(call.func, ast.Name) or call.func.id != "range" or len(call.args) != 1:
            return None
        if m[1] == "str":
            return f"{at.here} gives `range()` text, but it needs a whole number. {to_number(at, call.args[0])}"
        return f"{at.here} gives `range()` a decimal number, but it needs a whole one. Use `//` instead of `/`, or `int()`."
    if m := match(r"object of type '(int|float|NoneType)' has no len\(\)"):
        call = at.need(ast.Call)
        if len(call.args) != 1:
            return None
        if m[1] == "NoneType":
            return why_none(at, call.args[0])
        return f"{at.here} asks for the length of {at.show(call.args[0])}, but it is a number. `len()` counts the items of a list or the characters of a text."
    if m := match(r"cannot unpack non-iterable (\w+) object"):
        return f"{at.here} puts one value into several names. There must be one value for each name." if m[1] in NUMBERS else None
    return None


def is_looped(at, node):
    return any(isinstance(n, (ast.For, ast.comprehension)) and n.iter is node for n in ast.walk(at.tree))


def index_error(at, error, text):
    message = str(error)
    if message == "pop from empty list":
        return f"{at.here} takes an item out of a list that is already empty. Check that it has items first."
    if not re.fullmatch(r"(list|tuple|string)( assignment)? index out of range", message):
        return None
    node = at.need(ast.Subscript)
    storing = isinstance(node.ctx, ast.Store)
    advice = f" To add an item, use `{at.text(node.value)}.append(…)`." if storing else ""
    try:
        holder, index = at.value(node.value), at.value(node.slice)
        if type(holder) not in (list, tuple, str) or type(index) is not int or -len(holder) <= index < len(holder):
            raise Unknown
    except Unknown:
        return f"{at.here} uses {at.show(node)}, but there is no item at that position. Positions start at 0, so the last one is the length minus 1.{advice}"
    what, size = at.show(node.value), len(holder)
    asks = f"{at.here} uses {at.show(node)}" + ("" if isinstance(node.slice, (ast.Constant, ast.UnaryOp)) else f", where {at.show(node.slice)} is {index}")
    if not size:
        return f"{asks}, but {what} is empty.{advice}"
    item = "character" if type(holder) is str else "item"
    span = "at position 0" if size == 1 else f"at positions 0 to {size - 1}"
    return f"{asks}, but {what} has {size} {item}{'s' * (size != 1)}, {span}.{advice}"


def key_error(at, error, text):
    node = at.need(ast.Subscript)
    holder, key = at.value(node.value), error.args[0]
    if type(holder) is not dict or type(key) not in (str, int, float) or key in holder:
        return None
    what, start = at.show(node.value), f"{at.here} looks for the key {code(repr(key))} in {at.show(node.value)}, but"
    if not holder:
        return f"{start} {what} is empty."
    other = next((k for k in list(holder)[:2000] if type(k) in (str, int) and type(k) is not type(key) and str(k) == str(key)), None)
    if other is not None:
        return f"{start} the key there is {code(repr(other))}, which is {kind(type(other).__name__)}."
    if type(key) is str and (meant := closest(key, holder)):
        return f"{start} it is not there. Did you mean {code(repr(meant))}?"
    names = [k for k in list(holder)[:5] if type(k) in (str, int, float)]
    if len(holder) <= 5 and len(names) == len(holder):
        return f"{start} it is not there. {what} has {', '.join(code(repr(k)) for k in names)}."
    return f"{start} it is not there. If it may be missing, use `.get()` instead of square brackets."


def value_error(at, error, text):
    message = str(error)
    if m := re.fullmatch(r"(?:invalid literal for (int)\(\) with base 10|could not convert string to (float)): (.*)", message, re.S):
        try:
            words = ast.literal_eval(m[3])
        except (SyntaxError, ValueError):
            return None
        start = f"{at.here} turns text into a number, but"
        if type(words) is not str:
            return None
        if not words.strip():
            return f"{start} the text is empty. This happens when nothing is typed before pressing Enter, or when a line is blank."
        if m[1] and re.fullmatch(r"\s*[+-]?\d*\.\d*\s*", words) and any(c.isdigit() for c in words):
            return f"{start} {code(repr(words))} has a decimal point. Use `float()` instead of `int()`."
        if re.fullmatch(r"\s*[+-]?\d{1,3}(,\d{3})+(\.\d+)?\s*", words):
            return f"{start} {code(repr(words))} has a comma in it. Remove it first, with `.replace(\",\", \"\")`."
        if len(words.split()) > 1 and all(re.fullmatch(r"[+-]?\d+(\.\d+)?", part) for part in words.split()):
            return f"{start} {code(repr(words))} holds several numbers. Separate them with `.split()` first."
        return f"{start} {code(repr(words))} is not a number."
    if m := re.fullmatch(r"(?:not enough|too many) values to unpack \(expected (\d+), got (\d+)\)", message):
        names, values = int(m[1]), int(m[2])
        return f"{at.here} puts {values} value{'s' * (values != 1)} into {names} name{'s' * (names != 1)}. There must be one value for each name."
    return None


def zero_division(at, error, text):
    node = at.need(ast.BinOp, ast.AugAssign)
    if not isinstance(node.op, (ast.Div, ast.FloorDiv, ast.Mod)):
        return None
    below = node.right if isinstance(node, ast.BinOp) else node.value
    if isinstance(below, ast.Constant):
        return f"{at.here} divides by 0, which is not possible."
    return f"{at.here} divides by {at.show(below)}, which is 0 here. Check that it is not 0 before dividing."


def attribute_error(at, error, text):
    name, holder = error.name, error.obj
    if not name:
        return None
    node = at.need(ast.Attribute)
    if node.attr != name:
        return None
    what, type_name = at.show(node.value), type(holder).__name__
    if holder is None:
        return why_none(at, node.value)
    meant = suggestion(name, text)
    ending = f" Did you mean `{meant}`?" if meant else ""
    if isinstance(holder, types.ModuleType):
        file, module = getattr(holder, "__file__", None) or "", holder.__name__
        if file.startswith(HOME + "/") and module in sys.stdlib_module_names:
            return f"{at.here} uses {code(module + '.' + name)}, but your own file {os.path.basename(file)} was loaded instead of Python's `{module}` module. Rename your file."
        inner = vars(holder).get(module)
        if isinstance(inner, type) and hasattr(inner, name):  # datetime.now()
            ending = f" Did you mean {code(f'{module}.{module}.{name}')}?"
        return f"{at.here} uses {code(module + '.' + name)}, but the `{module}` module has nothing called `{name}`.{ending}"
    if type(holder) in (list, str, dict, tuple, set, int, float):
        if name in ("length", "size", "len") and hasattr(type(holder), "__len__"):
            return f"{at.here} uses `.{name}`, but Python gets the length with `len({at.text(node.value)})`."
        if other := OTHER_LANGUAGES.get((type_name, name)):
            ending = f" In Python it is `{other}`."
        return f"{at.here} uses `.{name}` on {what}, but it is {kind(type_name)}, which has nothing called `{name}`.{ending}"
    if getattr(type(holder), "__module__", None) == "__main__":
        return f"{at.here} uses {at.show(node)}, but this {code(type_name)} has nothing called `{name}`.{ending or ' Check the spelling, and that `__init__` sets it.'}"
    return None


def file_error(at, error, text):
    wanted = error.filename
    if error.errno != errno.ENOENT or error.filename2 is not None or not isinstance(wanted, str) or not wanted:
        return None
    if re.match(r"[A-Za-z]:[\\/]|/Users/|/home/(?!user/)|~", wanted):
        return f"{at.here} opens {code(wanted)}, which is a place on your computer. Programs here only see the files in Files, so upload it there and use just its name."
    path = os.path.abspath(wanted)
    folder, name = os.path.split(path)
    if not path.startswith(HOME + "/") or os.path.exists(path):
        return None
    if not os.path.isdir(folder):
        return f"{at.here} uses {code(wanted)}, but there is no folder called {code(os.path.relpath(folder, HOME))} in Files."
    meant = closest(name, os.listdir(folder))
    ending = f"Did you mean {code(meant)}?" if meant else "Check the name, or upload the file there."
    return f"{at.here} uses {code(wanted)}, but there is no file with that name in Files. {ending}"


RULES = {
    NameError: name_error, UnboundLocalError: name_error, TypeError: type_error, IndexError: index_error, KeyError: key_error,
    ValueError: value_error, ZeroDivisionError: zero_division, AttributeError: attribute_error,
}


def explain(error, text, running):
    """Returns a sentence and where the error is. Either may be None. `text` is Python's own message."""
    steps = frames(error)
    if isinstance(error, SyntaxError) and error.filename and is_learners(error.filename) and error.lineno:
        inside = [s for s in steps if s.tb_frame.f_code.co_filename == "<string>"]
        if not inside:
            return explain_syntax(error, here(error.filename, error.lineno, running)), (error.filename, error.lineno)
    own = [s for s in steps if is_learners(s.tb_frame.f_code.co_filename)]
    if not own:
        return None, None
    place = own[-1].tb_frame.f_code.co_filename, own[-1].tb_lineno
    rule = file_error if type(error) is FileNotFoundError else RULES.get(type(error))
    # An error raised inside a library is about the library's code, except for a missing file.
    if not rule or steps[-1] is not own[-1] and rule is not file_error:
        return None, place
    try:
        at = Place(own[-1], running)
        # The program raised this itself, with its own message.
        return None if at.node(ast.Raise) else rule(at, error, text), place
    except Unknown:
        return None, place
