"""A larger program: classes, inheritance, JSON storage, validation and a text menu."""
import json, os
from dataclasses import asdict, dataclass, field
from datetime import date, timedelta

class LibraryError(Exception): pass
class NotFound(LibraryError): pass

@dataclass
class Book:
    isbn: str
    title: str
    author: str
    copies: int = 1

@dataclass
class Member:
    name: str
    limit: int = 2
    borrowed: dict = field(default_factory=dict)
    kind: str = "member"
    def can_borrow(self): return len(self.borrowed) < self.limit

@dataclass
class Student(Member):
    limit: int = 1
    kind: str = "student"

class Library:
    kinds = {"member": Member, "student": Student}
    def __init__(self, path, today):
        self.path, self.today, self.books, self.members = path, today, {}, {}
        if os.path.exists(path): self.load()
    def load(self):
        with open(self.path) as f: raw = json.load(f)
        self.books = {b["isbn"]: Book(**b) for b in raw["books"]}
        self.members = {m["name"]: self.kinds[m["kind"]](**m) for m in raw["members"]}
    def save(self):
        with open(self.path, "w") as f:
            json.dump({"books": [asdict(b) for b in self.books.values()], "members": [asdict(m) for m in self.members.values()]}, f, indent=1)
    def find(self, where, key):
        try: return where[key]
        except KeyError: raise NotFound(f"{key!r} not found") from None
    def borrow(self, name, isbn):
        m, b = self.find(self.members, name), self.find(self.books, isbn)
        if not m.can_borrow(): raise LibraryError(f"{name} has reached the limit of {m.limit}")
        if b.copies < 1: raise LibraryError(f"No copies of {b.title}")
        b.copies -= 1; m.borrowed[isbn] = str(self.today + timedelta(days=14))
        return m.borrowed[isbn]
    def give_back(self, name, isbn, on):
        m = self.find(self.members, name)
        due = date.fromisoformat(m.borrowed.pop(isbn)); self.books[isbn].copies += 1
        return max(0, (on - due).days) * 5
    def report(self):
        print(f"{'Title':<20}{'Author':<12}{'Left':>4}"); print("-" * 36)
        for b in sorted(self.books.values(), key=lambda b: b.title): print(f"{b.title:<20}{b.author:<12}{b.copies:>4}")

lib = Library("library.json", date(2024, 1, 1))
for b in (Book("1", "Muna Madan", "Devkota", 2), Book("2", "Python 101", "Driscoll")): lib.books[b.isbn] = b
lib.members.update(Asha=Student("Asha"), Ravi=Member("Ravi"))
while True:
    cmd, *args = input("> ").split() or [""]
    try:
        if cmd == "borrow": print("Due", lib.borrow(*args))
        elif cmd == "return": print("Fine", lib.give_back(*args, date(2024, 1, 20)))
        elif cmd == "report": lib.report()
        elif cmd == "quit": break
        else: print("Unknown command", repr(cmd))
    except LibraryError as e: print(f"{type(e).__name__}: {e}")
    except TypeError as e: print("Usage error")
lib.save()
again = Library("library.json", date(2024, 1, 2))
print(again.members, type(again.members["Asha"]).__name__)
