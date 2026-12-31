import sqlite3
con = sqlite3.connect("school.db")
con.executescript("CREATE TABLE s(id INTEGER PRIMARY KEY, name TEXT, m REAL); CREATE TABLE c(sid INT, t TEXT);")
con.executemany("INSERT INTO s(name, m) VALUES(?, ?)", [("Asha", 91.5), ("Ravi", 78), ("Mina", 85)])
con.execute("INSERT INTO c VALUES(1, 'Math')"); con.commit()
print(con.execute("SELECT name, m FROM s WHERE m > ? ORDER BY m DESC", (80,)).fetchall())
print(con.execute("SELECT avg(m), count(*) FROM s").fetchone(), con.execute("SELECT s.name, t FROM s JOIN c ON c.sid = s.id").fetchall())
try: con.execute("SELECT * FROM nothing")
except sqlite3.OperationalError as e: print(e)
con.close()
con = sqlite3.connect("school.db"); con.row_factory = sqlite3.Row
print([dict(r) for r in con.execute("SELECT * FROM s LIMIT 1")])
con.close()
import os; os.remove("school.db")
