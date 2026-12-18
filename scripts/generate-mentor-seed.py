"""Build a derived mentor-only seed from the version-controlled nickname roster."""
from pathlib import Path
import sqlite3

root = Path(__file__).resolve().parent.parent
db = sqlite3.connect(":memory:")
for migration in sorted((root / "migrations").glob("*.sql")):
    db.executescript(migration.read_text())
db.executescript((root / "seed/roster.sql").read_text())

def quote(value):
    return "'" + str(value).replace("'", "''") + "'"

lines = ["-- Generated mentor-only roster. Source: seed/roster.sql."]
for table, columns, query in [
    ("groups", "id,name", "SELECT id,name FROM groups ORDER BY id"),
    ("members", "group_id,name,role", "SELECT group_id,name,role FROM members WHERE role='mentor' ORDER BY group_id,id"),
    ("bingo_cards", "group_id,card_number", "SELECT group_id,card_number FROM bingo_cards ORDER BY group_id,card_number"),
]:
    rows = db.execute(query).fetchall()
    if not rows:
        raise ValueError(f"No rows found for {table}")
    lines.append(f"INSERT OR IGNORE INTO {table}({columns}) VALUES\n" +
                 ",\n".join("(" + ",".join(map(quote, row)) + ")" for row in rows) + ";")
(root / "seed/mentors.sql").write_text("\n".join(lines) + "\n")
print("Generated mentor-only seed.")
