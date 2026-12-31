from collections import deque
import heapq
def quick(a): return a if len(a) < 2 else quick([x for x in a[1:] if x < a[0]]) + [a[0]] + quick([x for x in a[1:] if x >= a[0]])
def merge(a):
    if len(a) < 2: return a
    m = len(a) // 2; l, r = merge(a[:m]), merge(a[m:]); o = []
    while l and r: o.append((l if l[0] <= r[0] else r).pop(0))
    return o + l + r
data = [(i * 7919) % 1009 for i in range(400)]
print(quick(data) == merge(data) == sorted(data))
G = {"A": {"B": 4, "C": 1}, "B": {"D": 1}, "C": {"B": 2, "D": 5}, "D": {}}
def dijkstra(s):
    dist, pq = {s: 0}, [(0, s)]
    while pq:
        d, u = heapq.heappop(pq)
        for v, w in G[u].items():
            if d + w < dist.get(v, 1e9): dist[v] = d + w; heapq.heappush(pq, (d + w, v))
    return dist
print(dijkstra("A"))
def bfs(maze):
    q, seen = deque([((0, 0), 0)]), {(0, 0)}
    while q:
        (r, c), d = q.popleft()
        if (r, c) == (len(maze) - 1, len(maze[0]) - 1): return d
        for a, b in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= a < len(maze) and 0 <= b < len(maze[0]) and maze[a][b] == "." and (a, b) not in seen: seen.add((a, b)); q.append(((a, b), d + 1))
print(bfs(["..#.", "#..#", "..#.", "...."]))
def queens(n, r=0, c=(), a=(), b=()): return 1 if r == n else sum(queens(n, r + 1, (*c, i), (*a, r + i), (*b, r - i)) for i in range(n) if i not in c and r + i not in a and r - i not in b)
print(queens(6))
class Node:
    def __init__(s, k): s.k, s.l, s.r = k, None, None
def ins(n, k):
    if not n: return Node(k)
    if k < n.k: n.l = ins(n.l, k)
    else: n.r = ins(n.r, k)
    return n
def walk(n): return walk(n.l) + [n.k] + walk(n.r) if n else []
root = None
for k in (50, 30, 70, 20, 40): root = ins(root, k)
print(walk(root))
sieve = bytearray([1]) * 200000; sieve[:2] = b"\0\0"
for i in range(2, 448):
    if sieve[i]: sieve[i * i::i] = bytes(len(range(i * i, 200000, i)))
print(sum(sieve))
