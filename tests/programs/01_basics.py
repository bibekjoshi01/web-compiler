x, y = 7, 3
print(x + y, x - y, x * y, x / y, x // y, x % y, x ** y)
print(type(x), type(1.5), type("a"), type(None), type(True))
print("Total: %d, %.2f" % (x, y), "{:>8}|{:<8}|{:^8}".format("r", "l", "c"))
print(f"{x=} {3.14159:.2f} {1234567:,} {255:#x} {5:08b} {0.256:.1%}")
print("a", "b", sep="-", end="!\n")
print(0.1 + 0.2, round(2.5), round(3.5), 10 ** 30, -7 // 2, -7 % 3)
print(bool([]), bool("0"), 3 > 2 > 1, not 1, 1 and 0, "" or "default")
name = "Python Programming"
print(name[0], name[-1], name[2:6], name[::-1], name.upper(), name.split(), len(name), name.replace("P", "J"))
print("नमस्ते", "日本語", "🎉", "é", len("🎉"))
print("""multi
line""", r"raw\n", "tab\tend", 'quote"s')
