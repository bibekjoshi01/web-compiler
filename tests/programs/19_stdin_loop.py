import sys
total = 0
for line in sys.stdin:
    total += int(line)
    print("running", total)
print("end", total, repr(sys.stdin.read()))
