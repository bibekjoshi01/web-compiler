import atexit, sys
atexit.register(print, "cleanup")
print("before")
sys.stderr.write("to stderr\n")
sys.exit("fatal: stopping")
