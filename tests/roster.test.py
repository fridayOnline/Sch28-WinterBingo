"""Regression coverage for stable nickname updates without changing bingo history."""
import sqlite3
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCHEMA = (ROOT / "migrations/0001_initial.sql").read_text()
MIGRATION = (ROOT / "migrations/0002_roster_keys.sql").read_text()
ROSTER = (ROOT / "seed/roster.sql").read_text()


class RosterSyncTests(unittest.TestCase):
    def test_existing_ids_and_completed_missions_survive(self):
        db = sqlite3.connect(":memory:")
        db.executescript(SCHEMA)
        # Existing environments may have allocated different numeric IDs.
        db.execute("INSERT INTO groups VALUES ('A', '旧班名')")
        db.execute("INSERT INTO members(id,group_id,name,role) VALUES (91,'A','くどう','mentor')")
        db.execute("INSERT INTO members(id,group_id,name,role) VALUES (150,'A','さえ','member')")
        db.execute("INSERT INTO bingo_cards(id,group_id,revision) VALUES (42,'A',7)")
        db.execute("""INSERT INTO missions VALUES
            (99,42,'A',3,'保存するミッション',91,150,'2026-12-20T00:00:00Z',
             '2026-12-19T00:00:00Z','2026-12-20T00:00:00Z')""")
        history = db.execute("SELECT * FROM missions").fetchall()
        db.executescript(MIGRATION)
        db.executescript(ROSTER)
        updated = ROSTER.replace("'A','くどう班'", "'A','新しい班名'").replace(
            "'A-01','A','くどう','mentor'", "'A-01','A','新しいニックネーム','member'")
        db.executescript(updated)
        db.executescript(updated)
        self.assertEqual(db.execute("SELECT id,name,role FROM members WHERE roster_key='A-01'").fetchone(),
                         (91, '新しいニックネーム', 'member'))
        self.assertEqual(db.execute("SELECT * FROM missions").fetchall(), history)
        self.assertEqual(db.execute("SELECT id,revision FROM bingo_cards WHERE group_id='A'").fetchone(), (42,7))
        self.assertEqual(db.execute("SELECT COUNT(*) FROM members").fetchone()[0], 50)
        self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])
        db.execute("INSERT INTO members(roster_key,group_id,name,role) VALUES ('A-04','A','新メンバー','member')")
        db.executescript(updated)
        self.assertEqual(db.execute("SELECT COUNT(*) FROM members").fetchone()[0], 51)
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute("UPDATE members SET group_id='B' WHERE roster_key='A-01'")
        self.assertEqual(db.execute("SELECT * FROM missions").fetchall(), history)

    def test_new_database_initialization_is_repeatable(self):
        db = sqlite3.connect(":memory:")
        db.executescript(SCHEMA)
        db.executescript(MIGRATION)
        db.executescript(ROSTER)
        db.executescript(ROSTER)
        self.assertEqual(db.execute("SELECT COUNT(DISTINCT roster_key) FROM members").fetchone()[0], 50)
        self.assertEqual(db.execute("SELECT COUNT(*) FROM bingo_cards").fetchone()[0], 12)
        self.assertEqual(db.execute("SELECT name FROM groups ORDER BY id DESC LIMIT 2").fetchall(),
                         [('CMCA班',), ('ピナ班',)])
        self.assertEqual(db.execute("SELECT name,role FROM members WHERE group_id='L' ORDER BY id").fetchall(),
                         [('りょう', 'member'), ('めるつ', 'member'), ('おかゆ', 'member')])


if __name__ == "__main__":
    unittest.main()
