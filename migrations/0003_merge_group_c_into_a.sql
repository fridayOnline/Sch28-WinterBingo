-- C's missions cascade with its cards before their creators move to A.
DELETE FROM bingo_cards WHERE group_id = 'C';
UPDATE members SET group_id = 'A' WHERE group_id = 'C';
DELETE FROM groups WHERE id = 'C';
UPDATE groups SET name = 'くどう・ももんぐ班' WHERE id = 'A';
