import os
with open("notes.txt", "w") as f:
    f.write("first\nsecond\n")
    print(f.writelines(["third\n", "नमस्ते\n"]), f.tell(), f.closed)
with open("notes.txt", "a") as f:
    print("appended", 42, file=f)
with open("notes.txt") as f:
    print(f.readline(), f.read(3), f.readlines())
    f.seek(0)
    for n, line in enumerate(f, 1):
        print(n, line.rstrip())
with open("notes.txt", "r+") as f:
    f.write("FIRST"); f.seek(0, 2); print(f.tell())
print(open("notes.txt").read())
try: open("notes.txt", "x")
except FileExistsError as e: print(e)
try: open("nope/deep.txt")
except FileNotFoundError as e: print(e, e.errno == __import__("errno").ENOENT)
try:
    with open("notes.txt") as f: f.write("no")
except OSError as e: print(type(e).__name__, e)
print(os.path.exists("notes.txt"), os.path.getsize("notes.txt"), sorted(os.listdir(".")))
os.rename("notes.txt", "renamed.txt"); os.makedirs("a/b", exist_ok=True)
with open("a/b/c.txt", "w") as f: f.write("deep")
for root, dirs, files in os.walk("."):
    print(root, sorted(dirs), sorted(files))
os.remove("renamed.txt")
try: os.rmdir("a")
except OSError as e: print(type(e).__name__)
left_open = open("unclosed.txt", "w")
left_open.write("saved at exit")
