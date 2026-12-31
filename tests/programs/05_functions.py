from functools import lru_cache, partial, reduce, wraps

def f(a, b=2, *args, c, d=4, **kw):
    """Docs."""
    return a, b, args, c, d, kw
print(f(1, c=3), f(1, 5, 6, 7, c=8, z=9), f.__doc__, f.__name__, f.__defaults__)

def counter():
    n = 0
    def step():
        nonlocal n
        n += 1
        return n
    return step
c = counter(); c(); print(c())

def log(prefix):
    def deco(fn):
        @wraps(fn)
        def inner(*a, **k):
            print(prefix, fn.__name__, a, k)
            return fn(*a, **k)
        return inner
    return deco

@log(">>")
def add(x, y=1):
    return x + y
print(add(2, y=3))

@lru_cache(None)
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)
print(fib(90), fib.cache_info())

def gen(n):
    for i in range(n):
        got = yield i
        if got:
            print("got", got)
    return "done"
g = gen(3); print(next(g), g.send("hi"), next(g))
try:
    next(g)
except StopIteration as e:
    print("stop", e.value)
def outer():
    r = yield from gen(1)
    print(r)
print(list(outer()), sum(x * x for x in range(1000)))
print(list(map(lambda x: x * 2, [1, 2])), list(filter(None, [0, 1, ""])), reduce(lambda a, b: a * b, range(1, 11)), partial(add, 10)())
def hanoi(n, a, b, c):
    return 0 if n == 0 else hanoi(n - 1, a, c, b) + 1 + hanoi(n - 1, c, b, a)
print(hanoi(12, "A", "B", "C"))
