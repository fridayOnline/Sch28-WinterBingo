-- Nickname roster approved for GitHub publication. Use to initialize local or remote D1.
-- Repeatable; does not overwrite existing missions.
INSERT OR IGNORE INTO groups(id,name) VALUES
 ('A','くどう班'),('B','むた班'),('C','ももんぐ班'),('D','にとりん班'),('E','いち班'),('F','こーた班'),
 ('G','ことり班'),('H','さとたい班'),('I','アンビ班'),('J','いのべえ班'),('K','ピナ班');
INSERT OR IGNORE INTO members(group_id,name,role) VALUES
 ('A','くどう','mentor'),('A','さえ','member'),('A','ココ','member'),
 ('B','むた','mentor'),('B','ナナホ','member'),('B','タクト','member'),('B','ゆいゆ','member'),('B','わっきー','member'),
 ('C','ももんぐ','mentor'),('C','なろ','member'),('C','ぱる','member'),
 ('D','にとりん','mentor'),('D','みう','member'),('D','なる','member'),('D','ひま','member'),
 ('E','いち','mentor'),('E','かえで','member'),('E','gyunu','member'),('E','なつめ','member'),
 ('F','こーた','mentor'),('F','くろな','member'),('F','みやの','member'),('F','あーや','member'),('F','もとさん','member'),
 ('G','ことり','mentor'),('G','ダラ','member'),('G','てる','member'),('G','すとや','member'),
 ('H','さとたい','mentor'),('H','さわ','member'),('H','まさきち','member'),('H','ゴン','member'),('H','くぼすけ','member'),
 ('I','アンビ','mentor'),('I','kiip','member'),('I','まーぼー','member'),('I','さや','member'),('I','しほ','member'),
 ('J','いのべえ','mentor'),('J','とふみ','member'),('J','WitheR','member'),('J','ひろき','member'),('J','よしと','member'),
 ('K','ピナ','mentor'),('K','茄子夫','member'),('K','ミラト','member'),('K','ほうえい','member');
INSERT OR IGNORE INTO bingo_cards(group_id,card_number) SELECT id,1 FROM groups;
