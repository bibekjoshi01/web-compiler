import csv, json, pickle, struct, shutil, tempfile, zipfile
from pathlib import Path
rows = [{"name": "Asha", "marks": 91}, {"name": "Ravi, Jr", "marks": 78}]
with open("marks.csv", "w", newline="") as f:
    w = csv.DictWriter(f, ["name", "marks"]); w.writeheader(); w.writerows(rows)
print(Path("marks.csv").read_text().splitlines())
with open("marks.csv", newline="") as f:
    back = list(csv.DictReader(f))
print(back, sum(int(r["marks"]) for r in back) / len(back))
data = {"n": None, "t": True, "l": [1, 2.5, "é"], "d": {"x": 1}}
Path("d.json").write_text(json.dumps(data, indent=2, sort_keys=True))
print(json.load(open("d.json")) == data, Path("d.json").read_text())
try: json.loads("{bad}")
except json.JSONDecodeError as e: print(e)
with open("p.bin", "wb") as f: pickle.dump(data, f)
with open("p.bin", "rb") as f: print(pickle.load(f))
with open("raw.bin", "wb") as f: f.write(struct.pack("<IhB", 70000, -5, 200)); f.write(bytes(range(5)))
with open("raw.bin", "rb") as f:
    print(struct.unpack("<IhB", f.read(7)), f.read().hex())
p = Path("sub") / "x.txt"; p.parent.mkdir(); p.write_text("hi")
print(p.name, p.stem, p.suffix, p.exists(), sorted(map(str, Path(".").rglob("*.txt"))), p.resolve().name)
shutil.copy(p, "copy.txt"); shutil.rmtree("sub"); print(p.exists(), Path("copy.txt").read_text())
with zipfile.ZipFile("z.zip", "w") as z: z.write("copy.txt")
print(zipfile.ZipFile("z.zip").namelist()); Path("z.zip").unlink()
with tempfile.TemporaryDirectory() as d: Path(d, "t").touch(); print(len(list(Path(d).iterdir())))
