for i in range(1, 16):
    print("FizzBuzz" if i % 15 == 0 else "Fizz" if i % 3 == 0 else "Buzz" if i % 5 == 0 else i, end=" ")
print()
n = 5
for i in range(n):
    print(" " * (n - i - 1) + "*" * (2 * i + 1))
i = 0
while True:
    i += 1
    if i == 3:
        continue
    if i > 5:
        break
    print(i)
else:
    print("never")
for i in range(3):
    pass
else:
    print("for else")
primes = [p for p in range(2, 60) if all(p % d for d in range(2, int(p ** 0.5) + 1))]
print(primes)
for a, b in zip("abc", range(3)):
    print(a, b)
print([(i, v) for i, v in enumerate("xy", 1)])
