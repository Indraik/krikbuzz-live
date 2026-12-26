INSERT INTO teams (name, short_code) VALUES ('India','IND'), ('Australia','AUS');

INSERT INTO players (team_id, name, playing_role, batting_order)
SELECT t.id, p.name, p.role, p.position
FROM (VALUES
    ('IND','Rohit Sharma','BATTER',1),
    ('IND','Yashasvi Jaiswal','BATTER',2),
    ('IND','Virat Kohli','BATTER',3),
    ('IND','Suryakumar Yadav','BATTER',4),
    ('IND','Rishabh Pant','WICKET_KEEPER',5),
    ('IND','Hardik Pandya','ALL_ROUNDER',6),
    ('IND','Ravindra Jadeja','ALL_ROUNDER',7),
    ('IND','Axar Patel','ALL_ROUNDER',8),
    ('IND','Kuldeep Yadav','BOWLER',9),
    ('IND','Jasprit Bumrah','BOWLER',10),
    ('IND','Arshdeep Singh','BOWLER',11),
    ('AUS','David Warner','BATTER',1),
    ('AUS','Travis Head','BATTER',2),
    ('AUS','Mitchell Marsh','ALL_ROUNDER',3),
    ('AUS','Glenn Maxwell','ALL_ROUNDER',4),
    ('AUS','Marcus Stoinis','ALL_ROUNDER',5),
    ('AUS','Tim David','BATTER',6),
    ('AUS','Matthew Wade','WICKET_KEEPER',7),
    ('AUS','Pat Cummins','BOWLER',8),
    ('AUS','Mitchell Starc','BOWLER',9),
    ('AUS','Adam Zampa','BOWLER',10),
    ('AUS','Josh Hazlewood','BOWLER',11)
) AS p(code, name, role, position)
JOIN teams t ON t.short_code = p.code
ORDER BY t.id, p.position;

INSERT INTO matches (id, team_a_id, team_b_id, match_format, overs_per_innings, simulator_enabled, last_seq)
SELECT 'demo', a.id, b.id, 'T20', 20, true, 0
FROM teams a CROSS JOIN teams b
WHERE a.short_code = 'IND' AND b.short_code = 'AUS';
