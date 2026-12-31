class AppError(Exception):
    def __init__(self, code, msg):
        super().__init__(msg)
        self.code = code
def risky(n):
    try:
        if n == 0: raise AppError(42, "custom")
        if n == 1: return 1 / 0
        if n == 2: return {}["k"]
        if n == 3: return [][5]
        if n == 4: return "a" + 1
        if n == 5: return int("x")
        if n == 6: return None.foo
        if n == 7: return open("missing.txt")
        if n == 8: return undefined_name
        return "ok"
    except AppError as e:
        return f"{type(e).__name__} {e.code} {e}"
    except (ZeroDivisionError, LookupError) as e:
        return f"{type(e).__name__}: {e}"
    except Exception as e:
        return f"other {type(e).__name__}: {e}"
    finally:
        print("finally", n, end="; ")
for i in range(10):
    print(risky(i))
try:
    try:
        1 / 0
    except ZeroDivisionError as e:
        raise ValueError("bad") from e
except ValueError as e:
    print(repr(e), repr(e.__cause__))
try:
    raise ExceptionGroup("many", [ValueError(1), TypeError(2)])
except* ValueError as g:
    print("group", g.exceptions)
except* TypeError as g:
    print("group", g.exceptions)
class Ctx:
    def __enter__(self): print("enter"); return self
    def __exit__(self, t, v, tb): print("exit", t.__name__ if t else None); return True
with Ctx():
    raise RuntimeError("swallowed")
try:
    assert 1 == 2, "math works"
except AssertionError as e:
    print("assert", e)
def deep(n): return deep(n + 1)
try:
    deep(0)
except RecursionError as e:
    print("RecursionError", str(e)[:32])
