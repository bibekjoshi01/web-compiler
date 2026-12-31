total = 0
for i in range(2_000_000): total += i * i % 7
print(total)
print(len(str(2 ** 100000)) if hasattr(__import__("sys"), "x") else (2 ** 100000) % 1000007)
words = {}
for i in range(200000): words[f"k{i % 5000}"] = words.get(f"k{i % 5000}", 0) + 1
print(len(words), words["k42"])
for i in range(3000): print("line", i)
