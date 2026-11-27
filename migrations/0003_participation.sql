CREATE VIEW IF NOT EXISTS cycle_participation AS
SELECT p.cycle,p.member,p.status,r.score FROM progress p LEFT JOIN ratings r USING(cycle,member)
UNION ALL
SELECT r.cycle,r.member,'tried',r.score FROM ratings r
WHERE NOT EXISTS(SELECT 1 FROM progress p WHERE p.cycle=r.cycle AND p.member=r.member);
