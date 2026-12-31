from typing import Generic, NamedTuple, Protocol, TypedDict
def kind(v):
    match v:
        case 0: return "zero"
        case int(n) if n < 0: return "negative"
        case int() | float(): return "number"
        case [a, *rest]: return f"list {a} +{len(rest)}"
        case {"type": "point", "x": x}: return f"point {x}"
        case str() as s: return "text " + s
        case _: return "other"
print([kind(v) for v in (0, -3, 2.5, [1, 2, 3], {"type": "point", "x": 9}, "hi", None)])
class Stack[T]:
    def __init__(self): self.items: list[T] = []
    def push(self, v: T): self.items.append(v)
s = Stack[int](); s.push(1); print(s.items, Stack[int])
if (n := len("walrus")) > 5: print(n)
class P(NamedTuple): x: int; y: int = 0
class T(TypedDict): a: int
print(P(1), T(a=1), P(1)._asdict())
def pos(a, /, b, *, c): return a, b, c
print(pos(1, b=2, c=3))
try: pos(a=1, b=2, c=3)
except TypeError as e: print(e)
print(f"{'nested ' + f'{1 + 1}'}", 1_000_000, 0b11, 0o17, 1e3, 3 + 4j, abs(3 + 4j))
