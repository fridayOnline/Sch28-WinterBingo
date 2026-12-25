-- Nickname roster approved for GitHub publication.
-- Apply migrations first. Keep roster_key unchanged when renaming a person.
-- New people need new unique keys. Omitted rows are retained to preserve history.
INSERT INTO groups(id,name) VALUES
 ('A','くどう・ももんぐ班'),
 ('B','むた班'),
 ('D','にとりん班'),
 ('E','いち班'),
 ('F','こーた班'),
 ('G','ことり班'),
 ('H','さとたい班'),
 ('I','アンビ班'),
 ('J','いのべえ班'),
 ('K','ピナ班'),
 ('L','CMCA班')
ON CONFLICT(id) DO UPDATE SET name=excluded.name;
INSERT INTO members(roster_key,group_id,name,role) VALUES
 ('A-01','A','くどう','mentor'),
 ('A-02','A','さえ','member'),
 ('A-03','A','ココ','member'),
 ('B-01','B','むた','mentor'),
 ('B-02','B','ナナホ','member'),
 ('B-03','B','タクト','member'),
 ('B-04','B','ゆいゆ','member'),
 ('B-05','B','わっきー','member'),
 ('C-01','A','ももんぐ','mentor'),
 ('C-02','A','なろ','member'),
 ('C-03','A','ぱる','member'),
 ('D-01','D','にとりん','mentor'),
 ('D-02','D','みう','member'),
 ('D-03','D','なる','member'),
 ('D-04','D','ひま','member'),
 ('E-01','E','いち','mentor'),
 ('E-02','E','かえで','member'),
 ('E-03','E','gyunu','member'),
 ('E-04','E','なつめ','member'),
 ('F-01','F','こーた','mentor'),
 ('F-02','F','くろな','member'),
 ('F-03','F','みやの','member'),
 ('F-04','F','あーや','member'),
 ('F-05','F','もとさん','member'),
 ('G-01','G','ことり','mentor'),
 ('G-02','G','ダラ','member'),
 ('G-03','G','てる','member'),
 ('G-04','G','すとや','member'),
 ('H-01','H','さとたい','mentor'),
 ('H-02','H','さわ','member'),
 ('H-03','H','まさきち','member'),
 ('H-04','H','ゴン','member'),
 ('H-05','H','くぼすけ','member'),
 ('I-01','I','アンビ','mentor'),
 ('I-02','I','kiip','member'),
 ('I-03','I','まーぼー','member'),
 ('I-04','I','さや','member'),
 ('I-05','I','しほ','member'),
 ('J-01','J','いのべえ','mentor'),
 ('J-02','J','とふみ','member'),
 ('J-03','J','WitheR','member'),
 ('J-04','J','ひろき','member'),
 ('J-05','J','よしと','member'),
 ('K-01','K','ピナ','mentor'),
 ('K-02','K','茄子夫','member'),
 ('K-03','K','ミラト','member'),
 ('K-04','K','ほうえい','member'),
 ('L-01','L','りょう','member'),
 ('L-02','L','めるつ','member'),
 ('L-03','L','おかゆ','member')
ON CONFLICT(roster_key) DO UPDATE SET group_id=excluded.group_id,name=excluded.name,role=excluded.role;
INSERT OR IGNORE INTO bingo_cards(group_id,card_number) SELECT id,1 FROM groups;

-- Group-local creator IDs preserve the composite foreign keys on missions.
INSERT INTO members(roster_key,group_id,name,role)
SELECT 'guest:' || g.id || ':' || m.roster_key, g.id, m.name, 'member'
FROM groups g CROSS JOIN members m
WHERE g.id <> 'L' AND m.group_id='L' AND m.roster_key IN ('L-02','L-03')
ON CONFLICT(roster_key) DO UPDATE SET name=excluded.name;
