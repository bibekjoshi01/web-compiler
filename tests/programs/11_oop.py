from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from enum import Enum, auto
import math

class Shape(ABC):
    count = 0
    def __init__(self): Shape.count += 1
    @abstractmethod
    def area(self): ...
    def __lt__(self, o): return self.area() < o.area()
    def __repr__(self): return f"{type(self).__name__}({self.area():.2f})"
class Circle(Shape):
    def __init__(self, r): super().__init__(); self.r = r
    def area(self): return math.pi * self.r ** 2
class Rect(Shape):
    def __init__(self, w, h): super().__init__(); self.w, self.h = w, h
    def area(self): return self.w * self.h
class Square(Rect):
    def __init__(self, s): super().__init__(s, s)
print(sorted([Circle(2), Rect(3, 4), Square(2)]), Shape.count, isinstance(Square(1), Rect), Square.__mro__)
try: Shape()
except TypeError as e: print(e)

class Vec:
    __slots__ = ("x", "y")
    def __init__(s, x, y): s.x, s.y = x, y
    def __add__(s, o): return Vec(s.x + o.x, s.y + o.y)
    def __mul__(s, k): return Vec(s.x * k, s.y * k)
    __rmul__ = __mul__
    def __eq__(s, o): return (s.x, s.y) == (o.x, o.y)
    def __hash__(s): return hash((s.x, s.y))
    def __iter__(s): yield s.x; yield s.y
    def __len__(s): return 2
    def __getitem__(s, i): return (s.x, s.y)[i]
    def __call__(s): return "called"
    def __str__(s): return f"<{s.x}, {s.y}>"
v = Vec(1, 2) + 3 * Vec(1, 1)
print(v, v == Vec(4, 5), list(v), len(v), v[1], v(), {v: 1}[Vec(4, 5)])
try: v.z = 1
except AttributeError as e: print(e)

class Temp:
    def __init__(s, c): s.c = c
    @property
    def f(s): return s.c * 9 / 5 + 32
    @f.setter
    def f(s, v): s.c = (v - 32) * 5 / 9
    @classmethod
    def boiling(cls): return cls(100)
    @staticmethod
    def unit(): return "C"
t = Temp.boiling(); print(t.f, t.unit()); t.f = 32; print(t.c)

@dataclass(order=True)
class Item:
    price: float
    name: str = field(compare=False)
    tags: list = field(default_factory=list, compare=False)
print(max(Item(3, "a"), Item(5, "b", ["x"])), Item(3, "q") == Item(3, "z"))
@dataclass(frozen=True)
class F: x: int
try: F(1).x = 2
except Exception as e: print(type(e).__name__, e)

class Color(Enum):
    RED = auto(); BLUE = auto()
print(Color.RED, Color["BLUE"].value, list(Color), Color(1) is Color.RED)

class A:
    def hi(self): return "A"
class B(A):
    def hi(self): return "B" + super().hi()
class C(A):
    def hi(self): return "C" + super().hi()
class D(B, C):
    def hi(self): return "D" + super().hi()
print(D().hi(), [k.__name__ for k in D.mro()])
class Meta(type):
    reg = []
    def __new__(m, n, b, d): m.reg.append(n); return super().__new__(m, n, b, d)
class M1(metaclass=Meta): pass
class M2(M1): pass
print(Meta.reg)
class Positive:
    def __set_name__(s, o, n): s.n = "_" + n
    def __get__(s, o, t=None): return getattr(o, s.n)
    def __set__(s, o, v):
        if v <= 0: raise ValueError(f"{s.n[1:]} must be positive")
        setattr(o, s.n, v)
class Box:
    w = Positive()
    def __init__(s, w): s.w = w
    def __private(s): return 1
print(Box(3).w, [n for n in dir(Box) if "private" in n])
try: Box(-1)
except ValueError as e: print(e)
