"""Explains code that Python cannot read."""

import keyword
import re

CLOSING = {"(": ")", "[": "]", "{": "}"}


def explain_syntax(error, here):
    message, line = error.msg or "", (error.text or "").rstrip()
    code = line.strip()
    before = line[: max(0, (error.offset or 1) - 1)].strip()

    def match(pattern):
        return re.fullmatch(pattern, message, re.S)

    # Spaces at the start of lines.
    if m := match(r"expected an indented block after (?:'(\w+)' statement|(function|class) definition|.*) on line (\d+)"):
        block = f"`{m[1]}`" if m[1] else "`def`" if m[2] == "function" else "`class`" if m[2] else "block"
        if code and error.lineno > int(m[3]):
            return f"{here} belongs to the {block} on line {m[3]}, so it must start with spaces. Press Tab at the start of the line."
        return f"The {block} on line {m[3]} has nothing inside it. Add a line below it that starts with 4 spaces."
    if message == "unexpected indent":
        return f"{here} starts with more spaces than the lines around it. Remove the extra spaces."
    if message == "unindent does not match any outer indentation level":
        return f"{here} does not line up with the lines above it. Lines that belong together must start with the same number of spaces."
    if message == "inconsistent use of tabs and spaces in indentation":
        return f"{here} mixes tabs and spaces at the start. Delete them and use only spaces."

    # Brackets and quotes.
    if m := match(r"'([(\[{])' was never closed"):
        return f"{here} opens a `{m[1]}` that is never closed. Add the missing `{CLOSING[m[1]]}`."
    if m := match(r"unmatched '([)\]}])'"):
        return f"{here} has a `{m[1]}` without an opening bracket before it. Remove it, or add the missing one."
    if m := match(r"closing parenthesis '(.)' does not match opening parenthesis '(.)'(?: on line (\d+))?"):
        where = f" on line {m[3]}" if m[3] else ""
        return f"{here} closes with `{m[1]}`, but the bracket opened{where} is `{m[2]}`. Close it with `{CLOSING[m[2]]}`."
    if match(r"unterminated triple-quoted (?:\w-)?string literal.*"):
        return f"{here} starts a text with three quotes that is never closed. Add three quotes at its end."
    if match(r"unterminated (?:\w-)?string literal.*"):
        return f"{here} has a text without a closing quote. If the text contains an apostrophe, put double quotes around it: `\"It's\"`."
    if match(r"invalid character '[“”‘’]' \(U\+\w+\)"):
        return f"{here} has curly quotes, often from copying a web page or document. Type them again as straight quotes."

    # Words and signs.
    if re.match(r"else +if\b|elseif\b|elsif\b", code) and re.match(r"invalid syntax|expected", message):
        return f"{here} should use `elif`, which is how Python writes “else if”."
    if message == "expected ':'" and before:
        return f"{here} needs a `:` after `{before[-40:].replace('`', chr(39))}`."
    if m := match(r"Missing parentheses in call to '(\w+)'\. Did you mean .*"):
        return f"{here} needs brackets after `{m[1]}`: `{m[1]}(…)`."
    if match(r"invalid syntax\. Maybe you meant '==' or ':=' instead of '='\?|cannot assign to .* here\. Maybe you meant '==' instead of '='\?"):
        if re.match(r"(if|elif|while)\b", code):
            return f"{here} uses one `=`, which gives a variable a value. To compare, use `==`."
        left = re.split(r"(?<![=!<>])=(?!=)", code)[0]
        if left != code and not re.fullmatch(r"[A-Za-z_][\w.]*", left.strip()) and all(left.count(a) == left.count(b) for a, b in CLOSING.items()):
            return f"{here} has something other than a name before the `=`. A name goes on the left, as in `age = 5`. To compare, use `==`."
    if m := match(r"invalid syntax\. Did you mean '(\w+)'\?"):
        return f"{here} has a word that Python does not know. Did you mean `{m[1]}`?"
    if match(r"invalid syntax\. Perhaps you forgot a comma\?"):
        return f"{here} has two values next to each other with nothing between them. A comma or a sign such as `+` may be missing."
    if message == "'await' outside function":
        return f"{here} uses `await`, which only works inside an `async def` function."
    if message == "expected 'except' or 'finally' block":
        return f"The `try` above {here[0].lower()}{here[1:]} needs an `except` part, which says what to do if something goes wrong."
    if message == "invalid decimal literal" and re.search(r"(?<!\w)\d+[A-Za-z_]", code):
        return f"{here} has a number joined to letters. A name can't start with a number."
    if m := match(r"'(return|yield)' outside function"):
        return f"{here} uses `{m[1]}`, which only works inside a function. Check the spaces at the start of the line."
    if m := match(r"'(break)' outside loop|'(continue)' not properly in loop"):
        return f"{here} uses `{m[1] or m[2]}`, which only works inside a loop. Check the spaces at the start of the line."
    if message == "invalid syntax" or message.startswith("expected"):
        plain = re.sub(r"\"[^\"]*\"|'[^']*'|#.*", "", code)  # Without texts and comments.
        if m := re.search(r"&&|\|\|", plain):
            return f"{here} uses `{m[0]}`, but Python writes it as `{'and' if m[0] == '&&' else 'or'}`."
        if m := re.fullmatch(r"(\w+) *(\+\+|--)", plain.strip()):
            return f"{here} uses `{m[2]}`, which Python does not have. Use `{m[1]} {m[2][0]}= 1`."
        if m := re.match(r"(\w+) *=(?!=)", plain):
            if keyword.iskeyword(m[1]):
                return f"{here} uses `{m[1]}` as a name, but Python keeps that word for itself. Choose another name."
        m = re.match(r"(if|elif|while|for|def|class|with)\b", plain)
        if m and ":" not in plain and all(plain.count(a) == plain.count(b) for a, b in CLOSING.items()):
            return f"{here} starts with `{m[1]}`, so it needs a `:` before the code that belongs to it."
        if m := re.match(r"(else|elif|except|finally)\b", plain):
            owner = "`try`" if m[1] in ("except", "finally") else "`if`"
            return f"{here} has an `{m[1]}` that does not follow {'a' if owner == '`try`' else 'an'} {owner}. It must line up with it, with no other lines in between."
    return None
