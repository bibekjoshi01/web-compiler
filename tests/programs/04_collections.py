from collections import Counter, OrderedDict, defaultdict, deque, namedtuple
a = [5, 2, 9, 1]
a.append(7); a.insert(0, 0); a.extend([3, 3]); a.remove(9); a.sort(reverse=True)
print(a, a.pop(), a.index(5), a.count(3), a[1:3], a[-2:], sorted(a), min(a))
t = (1, 2, 3)
first, *rest = t
print(first, rest, t + (4,), t * 2)
s = {1, 2, 3} | {3, 4}
print(s, s & {1, 9}, s - {1}, s ^ {1, 10}, 2 in s, frozenset([1]))
d = {"b": 2, "a": 1}
d["c"] = 3
d.update(z=26)
print(d, d.get("q", 0), sorted(d.items()), d.pop("b"), list(d), {**d, "a": 9}, d | {"n": 1})
for k, v in d.items():
    print(k, "->", v)
print(Counter("mississippi").most_common(2), Counter("aab") + Counter("b"))
g = defaultdict(list)
for w in "the cat then told them".split():
    g[w[0]].append(w)
print(dict(g), g)
q = deque([1, 2, 3], maxlen=3); q.append(4); q.appendleft(0); q.rotate(1)
print(q)
P = namedtuple("P", "x y")
print(P(1, 2), P(1, 2)._replace(x=5), P(1, 2) == (1, 2), OrderedDict(a=1))
m = [[1, 2, 3], [4, 5, 6]]
print([list(r) for r in zip(*m)], [x for r in m for x in r], {x: x * x for x in range(4)}, {x % 3 for x in range(9)})
import copy
b = copy.deepcopy(m); b[0][0] = 99
print(m, b)
