import sys, traceback, warnings
warnings.warn("old thing", DeprecationWarning)
warnings.warn("careful")
try:
    1 / 0
except ZeroDivisionError:
    traceback.print_exc()
print("err", file=sys.stderr)
print("bytes", flush=True); sys.stdout.buffer.write("raw é\n".encode()); sys.stdout.flush()
print("\033[31mred\033[0m", "a\rb")
