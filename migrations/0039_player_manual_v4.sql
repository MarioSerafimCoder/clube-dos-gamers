-- V4 uses independent entries so votes can retain their original foreign keys.
CREATE TABLE monthly_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  poll INTEGER NOT NULL REFERENCES polls(id),
  game INTEGER NOT NULL REFERENCES games(id),
  member TEXT NOT NULL REFERENCES members(id),
  reason TEXT NOT NULL DEFAULT '',
  UNIQUE(poll,game)
);
CREATE INDEX monthly_entries_member ON monthly_entries(poll,member);
INSERT INTO monthly_entries(poll,game,member,reason)
SELECT n.poll,n.game,n.member,n.reason FROM nominations n JOIN polls p ON p.id=n.poll
WHERE p.month IS NOT NULL AND p.drawn_at IS NULL AND p.draw_state IS NULL AND p.winner IS NULL
ORDER BY n.id;

ALTER TABLE polls ADD COLUMN draw_entries TEXT CHECK(draw_entries IS NULL OR json_valid(draw_entries));
ALTER TABLE cycles ADD COLUMN phase TEXT NOT NULL DEFAULT 'playing'
  CHECK(phase IN ('playing','awaiting_meeting','meeting','verdict','awaiting_close','closed'));
ALTER TABLE cycles ADD COLUMN closed_at INTEGER;
CREATE INDEX cycles_open_by_month ON cycles(month DESC) WHERE closed_at IS NULL;
CREATE INDEX cycles_by_game ON cycles(game);
ALTER TABLE meetings ADD COLUMN cycle INTEGER REFERENCES cycles(id);
ALTER TABLE meetings ADD COLUMN phase TEXT NOT NULL DEFAULT 'historical'
  CHECK(phase IN ('historical','planning','scheduled','in_progress','completed','postponed','cancelled'));
DROP INDEX meetings_planning_month;
CREATE UNIQUE INDEX meetings_planning_month ON meetings(planning_month)
  WHERE planning_month IS NOT NULL AND cycle IS NULL AND phase<>'cancelled';
CREATE UNIQUE INDEX meetings_cycle ON meetings(cycle) WHERE cycle IS NOT NULL AND phase<>'cancelled';
ALTER TABLE meetings ADD COLUMN closed_at INTEGER;
ALTER TABLE verified_attendance ADD COLUMN mode TEXT CHECK(mode IN ('player','listener'));
UPDATE meetings SET phase='planning' WHERE planning=1;
UPDATE meetings SET phase='scheduled' WHERE planning=0 AND starts>unixepoch();

CREATE TABLE club_admin_audit (
  id INTEGER PRIMARY KEY,
  actor TEXT NOT NULL REFERENCES members(id),
  action TEXT NOT NULL,
  subject TEXT NOT NULL,
  detail TEXT NOT NULL CHECK(json_valid(detail)),
  created INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TABLE meeting_roster (
  meeting INTEGER NOT NULL REFERENCES meetings(id),
  member TEXT NOT NULL REFERENCES members(id),
  result TEXT NOT NULL DEFAULT 'pending' CHECK(result IN ('pending','present','absent','excused','excluded')),
  PRIMARY KEY(meeting,member)
) WITHOUT ROWID;
CREATE INDEX meeting_roster_member ON meeting_roster(member,result);

CREATE VIEW official_cycle_participation AS
SELECT p.cycle,p.member,p.status,r.score
FROM progress p LEFT JOIN ratings r USING(cycle,member)
WHERE p.status IN ('playing','tried','finished');

CREATE TABLE draw_platforms (id INTEGER PRIMARY KEY, family TEXT NOT NULL);
INSERT INTO draw_platforms VALUES
  (18,'nes'),
  (51,'nes'),
  (99,'nes'),
  (19,'snes'),
  (58,'snes'),
  (4,'n64'),
  (33,'gb'),
  (22,'gbc'),
  (24,'gba'),
  (20,'nds'),
  (64,'sms'),
  (29,'md'),
  (35,'gg'),
  (32,'saturn'),
  (23,'dreamcast'),
  (7,'ps1'),
  (38,'psp'),
  (59,'atari'),
  (60,'atari'),
  (61,'atari'),
  (62,'atari'),
  (63,'atari'),
  (65,'atari'),
  (66,'atari'),
  (410,'atari'),
  (79,'neogeo'),
  (80,'neogeo'),
  (119,'neogeo'),
  (120,'neogeo'),
  (135,'neogeo'),
  (136,'neogeo'),
  (86,'pce'),
  (128,'pce'),
  (150,'pce'),
  (57,'wonderswan'),
  (123,'wonderswan'),
  (124,'wonderswan');
CREATE TABLE draw_platform_aliases (name TEXT PRIMARY KEY, family TEXT NOT NULL) WITHOUT ROWID;
INSERT INTO draw_platform_aliases VALUES
  ('nes','nes'),
  ('famicom','nes'),
  ('nes / famicom','nes'),
  ('nintendo entertainment system','nes'),
  ('nintendo entertainment system (nes)','nes'),
  ('family computer','nes'),
  ('family computer disk system','nes'),
  ('super nintendo','snes'),
  ('snes','snes'),
  ('super nintendo / snes','snes'),
  ('super famicom','snes'),
  ('super nintendo entertainment system','snes'),
  ('super nintendo entertainment system (snes)','snes'),
  ('nintendo 64','n64'),
  ('n64','n64'),
  ('game boy','gb'),
  ('gb','gb'),
  ('gameboy','gb'),
  ('game boy color','gbc'),
  ('gbc','gbc'),
  ('game boy advance','gba'),
  ('gba','gba'),
  ('nintendo ds','nds'),
  ('nds','nds'),
  ('ds','nds'),
  ('master system','sms'),
  ('sms','sms'),
  ('sega master system','sms'),
  ('sega master system/mark iii','sms'),
  ('mark iii','sms'),
  ('mega drive','md'),
  ('genesis','md'),
  ('sega genesis','md'),
  ('sega mega drive','md'),
  ('sega mega drive/genesis','md'),
  ('mega drive / genesis','md'),
  ('game gear','gg'),
  ('sega game gear','gg'),
  ('sega saturn','saturn'),
  ('saturn','saturn'),
  ('dreamcast','dreamcast'),
  ('sega dreamcast','dreamcast'),
  ('playstation','ps1'),
  ('playstation 1','ps1'),
  ('ps1','ps1'),
  ('psx','ps1'),
  ('sony playstation','ps1'),
  ('playstation 1 / ps1 / psx','ps1'),
  ('psp','psp'),
  ('playstation portable','psp'),
  ('atari','atari'),
  ('atari 2600','atari'),
  ('atari 5200','atari'),
  ('atari 7800','atari'),
  ('atari lynx','atari'),
  ('atari jaguar','atari'),
  ('atari jaguar cd','atari'),
  ('atari st','atari'),
  ('atari st/ste','atari'),
  ('atari 8-bit','atari'),
  ('neo geo','neogeo'),
  ('neo geo mvs','neogeo'),
  ('neo geo aes','neogeo'),
  ('neo geo cd','neogeo'),
  ('neo geo pocket','neogeo'),
  ('neo geo pocket color','neogeo'),
  ('hyper neo geo 64','neogeo'),
  ('pc engine','pce'),
  ('turbografx-16','pce'),
  ('turbografx-16/pc engine','pce'),
  ('pc engine / turbografx-16','pce'),
  ('pc engine cd','pce'),
  ('turbografx-16/pc engine cd','pce'),
  ('pc engine supergrafx','pce'),
  ('wonderswan','wonderswan'),
  ('wonderswan color','wonderswan'),
  ('swancrystal','wonderswan'),
  ('pico-8','pico8'),
  ('pico8','pico8'),
  ('pico 8','pico8'),
  ('cps','cps'),
  ('cps-1','cps'),
  ('cps1','cps'),
  ('cps-2','cps'),
  ('cps2','cps'),
  ('cps-3','cps'),
  ('cps3','cps'),
  ('capcom cps','cps'),
  ('capcom play system','cps'),
  ('cp system','cps'),
  ('cp system ii','cps'),
  ('cp system iii','cps');

CREATE TABLE draw_game_reviews (
  game INTEGER PRIMARY KEY REFERENCES games(id),
  compatibility TEXT CHECK(compatibility IN ('mame','portmaster','pico8','cps','blocked')),
  equivalent INTEGER REFERENCES games(id) CHECK(equivalent<>game),
  evidence TEXT NOT NULL
);
CREATE VIEW draw_games AS
WITH source AS (
  SELECT g.id,g.title,g.year,g.details,g.platform,s.external_id,r.compatibility,r.equivalent,
    coalesce(json_extract(g.details,'$.drawParent'),
      CASE WHEN lower(json_extract(g.details,'$.category'))='port' THEN json_extract(g.details,'$.parent.id') END,
      s.external_id) igdb_key
  FROM games g LEFT JOIN game_sources s ON s.game=g.id AND s.provider='igdb'
  LEFT JOIN draw_game_reviews r ON r.game=g.id
)
SELECT g.id,coalesce(base.id,g.id) identity,coalesce(base.title,g.title) title,
  coalesce(base.year,g.year) year,CASE WHEN base.id IS NULL THEN g.igdb_key ELSE base.igdb_key END igdb_key,
  lower(trim(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(coalesce(base.title,g.title),'-',' '),'–',' '),'—',' '),':',' '),'.',' '),'!',' '),'?',' '),'/',' '),'''',''),'’',''),'  ',' '),'  ',' '),'  ',' '),'  ',' '))) title_key,
  (SELECT json_group_array(lower(trim(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(a.value,'-',' '),'–',' '),'—',' '),':',' '),'.',' '),'!',' '),'?',' '),'/',' '),'''',''),'’',''),'  ',' '),'  ',' '),'  ',' '),'  ',' '))))
    FROM json_each(coalesce(base.details,g.details),'$.alternatives') a WHERE a.type='text') alt_keys,
  CASE
    WHEN g.compatibility='blocked' THEN 0
    WHEN g.compatibility IN ('mame','portmaster','pico8','cps') THEN 1
    WHEN EXISTS(SELECT 1 FROM json_each(g.details,'$.platformIds') p JOIN draw_platforms a ON a.id=p.value) THEN 1
    WHEN coalesce(json_array_length(g.details,'$.platformIds'),0)=0
      AND EXISTS(SELECT 1 FROM draw_platform_aliases a WHERE a.name=lower(trim(g.platform))) THEN 1
    WHEN EXISTS(SELECT 1 FROM json_each(g.details,'$.platformIds') WHERE value=52)
      OR lower(trim(g.platform)) IN ('arcade','mame','portmaster','arcade compatível com mame') THEN -1
    ELSE 0
  END eligible
FROM source g LEFT JOIN source base ON base.id=g.equivalent;

CREATE TRIGGER monthly_no_vote BEFORE INSERT ON votes
WHEN EXISTS(SELECT 1 FROM polls WHERE id=NEW.poll AND month IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'monthly draw has no vote'); END;
DROP TRIGGER xp_vote;
CREATE TRIGGER xp_vote AFTER INSERT ON votes
WHEN EXISTS(SELECT 1 FROM polls WHERE id=NEW.poll AND month IS NULL) BEGIN
  INSERT INTO xp_award(member,kind,ref) VALUES(NEW.member,'vote',NEW.poll);
END;
CREATE TRIGGER xp_monthly_nomination AFTER INSERT ON monthly_entries BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref)
  SELECT NEW.member,'nominate',NEW.poll||':'||NEW.game,NEW.poll
  WHERE NOT EXISTS(
    SELECT 1 FROM xp_events e JOIN draw_games previous ON previous.id=CAST(substr(e.ref,instr(e.ref,':')+1) AS INTEGER)
    JOIN draw_games next ON next.id=NEW.game
    WHERE e.member=NEW.member AND e.quota='nominate' AND e.period=CAST(NEW.poll AS TEXT)
    AND (next.identity=previous.identity OR next.igdb_key=previous.igdb_key OR (
      (next.igdb_key IS NULL OR previous.igdb_key IS NULL) AND next.year=previous.year
      AND (next.title_key=previous.title_key
        OR EXISTS(SELECT 1 FROM json_each(next.alt_keys) WHERE value=previous.title_key)
        OR EXISTS(SELECT 1 FROM json_each(previous.alt_keys) WHERE value=next.title_key))
    ))
  );
END;
CREATE TRIGGER queue_profile_identity AFTER UPDATE OF profile,avatar ON members
WHEN NEW.avatar IS NOT NULL AND length(trim(json_extract(NEW.profile,'$.bio'))) > 0
  AND NOT EXISTS(SELECT 1 FROM badges WHERE member=NEW.id AND code='character-1')
BEGIN
  INSERT INTO progression_queue(member) VALUES(NEW.id)
  ON CONFLICT(member) DO UPDATE SET revision=revision+1,available=0,failed=0,updated=unixepoch();
END;

CREATE INDEX club_admin_member_history ON club_admin_audit(subject,created,id) WHERE action='member.status';

CREATE TRIGGER track_meeting_start AFTER UPDATE OF phase ON meetings
WHEN OLD.phase='scheduled' AND NEW.phase='in_progress' BEGIN
  INSERT INTO meeting_roster(meeting,member)
  SELECT NEW.id,mc.member FROM member_credentials mc JOIN members p ON p.id=mc.member
  WHERE mc.joined<=NEW.starts AND coalesce((
    SELECT json_extract(a.detail,'$.from') FROM club_admin_audit a
    WHERE a.action='member.status' AND a.subject=mc.member AND a.created>NEW.starts ORDER BY a.id LIMIT 1
  ),p.status)='active';
  UPDATE cycles SET phase='meeting' WHERE id=NEW.cycle AND phase IN ('playing','awaiting_meeting');
END;
CREATE TRIGGER track_meeting_completion AFTER UPDATE OF phase ON meetings
WHEN OLD.phase='in_progress' AND NEW.phase='completed' BEGIN
  UPDATE meeting_roster SET result=CASE WHEN EXISTS(
    SELECT 1 FROM verified_attendance v WHERE v.meeting=NEW.id AND v.member=meeting_roster.member
  ) THEN 'present' ELSE 'absent' END WHERE meeting=NEW.id AND result='pending';
  UPDATE cycles SET phase='verdict' WHERE id=NEW.cycle AND phase='meeting';
END;
CREATE TRIGGER track_meeting_cancellation AFTER UPDATE OF phase ON meetings
WHEN OLD.phase='in_progress' AND NEW.phase='cancelled' BEGIN
  UPDATE cycles SET phase='awaiting_meeting' WHERE id=NEW.cycle AND phase='meeting';
END;

UPDATE xp_rules SET title='Votar em decisões do clube' WHERE kind='vote';
CREATE TRIGGER protect_closed_cycle BEFORE UPDATE ON cycles
WHEN OLD.closed_at IS NOT NULL AND (NEW.game<>OLD.game OR NEW.month<>OLD.month OR NEW.phase<>OLD.phase
  OR NEW.closed_at IS NOT OLD.closed_at)
BEGIN SELECT RAISE(ABORT,'cycle is closed'); END;
CREATE TRIGGER protect_draw_result BEFORE UPDATE OF winner,drawn_at,draw_state,draw_entries ON polls
WHEN OLD.month IS NOT NULL AND OLD.drawn_at IS NOT NULL AND (NEW.winner IS NOT OLD.winner
  OR NEW.drawn_at IS NOT OLD.drawn_at OR NEW.draw_state IS NOT OLD.draw_state OR NEW.draw_entries IS NOT OLD.draw_entries)
BEGIN SELECT RAISE(ABORT,'draw is final'); END;

CREATE VIEW official_verdict_eligibility AS
SELECT m.cycle,m.id meeting,p.member
FROM meetings m JOIN verified_attendance v ON v.meeting=m.id AND v.mode='player'
JOIN official_cycle_participation p ON p.cycle=m.cycle AND p.member=v.member
JOIN members active ON active.id=p.member AND active.status='active'
WHERE m.phase IN ('in_progress','completed');


-- Preserve persisted reward refs. Resolve manual and IGDB keys when checking future grants.
CREATE VIEW xp_game_refs AS
SELECT 'club:'||g.id ref,coalesce('igdb:'||g.igdb_key,'club:'||g.identity) identity FROM draw_games g
UNION ALL
SELECT 'igdb:'||s.external_id,coalesce('igdb:'||g.igdb_key,'club:'||g.identity)
FROM game_sources s JOIN draw_games g ON g.id=s.game WHERE s.provider='igdb';

DROP TRIGGER xp_award_write;
CREATE TRIGGER xp_award_write INSTEAD OF INSERT ON xp_award BEGIN
  INSERT INTO xp_events(member,kind,ref,period,quota,base,multiplier,xp)
  SELECT NEW.member,r.kind,NEW.ref,
    CASE r.scope WHEN 'daily' THEN date('now','-3 hours') WHEN 'cycle' THEN NEW.scope_ref ELSE '' END,
    r.quota,r.base,
    1-r.decay*((SELECT max(level) FROM xp_curve WHERE threshold<=t.xp)-1)/99.0,
    max(1,round(r.base*(1-r.decay*((SELECT max(level) FROM xp_curve WHERE threshold<=t.xp)-1)/99.0))
      - coalesce((SELECT sum(xp) FROM xp_events WHERE member=NEW.member
        AND kind=CASE r.kind WHEN 'cycle_try' THEN 'try' WHEN 'cycle_finish' THEN 'finish' END
        AND (ref=NEW.replaces OR (SELECT identity FROM xp_game_refs WHERE ref=xp_events.ref)=
          (SELECT identity FROM xp_game_refs WHERE ref=NEW.replaces))),0))
  FROM xp_rules r JOIN members m ON m.id=NEW.member AND m.status='active' JOIN xp_totals t ON t.member=m.id
  WHERE r.kind=NEW.kind
    AND NOT EXISTS(SELECT 1 FROM settings s,
      json_each(CASE WHEN json_valid(s.value) THEN s.value ELSE '[]' END) flag
      WHERE s.key='disabled_features' AND flag.value='journey')
    AND (r.scope='once' OR (SELECT count(*) FROM xp_events
      WHERE member=NEW.member AND quota=r.quota AND period=CASE r.scope WHEN 'daily' THEN date('now','-3 hours') ELSE NEW.scope_ref END)<r.cap)
    AND NOT EXISTS(SELECT 1 FROM xp_events WHERE member=NEW.member AND (kind=r.kind OR (r.quota='publication' AND quota=r.quota)) AND ref=NEW.ref)
    AND NOT (r.kind IN ('try','finish','rate','review','save','favorite') AND EXISTS(
      SELECT 1 FROM xp_events e WHERE e.member=NEW.member AND e.kind=r.kind
        AND (SELECT identity FROM xp_game_refs WHERE ref=e.ref)=(SELECT identity FROM xp_game_refs WHERE ref=NEW.ref)))
    AND NOT (r.kind IN ('cycle_try','cycle_finish') AND EXISTS(
      SELECT 1 FROM xp_events e WHERE e.member=NEW.member AND e.kind=r.kind
        AND substr(e.ref,1,instr(e.ref,':'))=substr(NEW.ref,1,instr(NEW.ref,':'))
        AND (SELECT identity FROM xp_game_refs WHERE ref=substr(e.ref,instr(e.ref,':')+1))=
          (SELECT identity FROM xp_game_refs WHERE ref=NEW.replaces)))
    AND NOT (r.kind IN ('try','finish') AND EXISTS(
      SELECT 1 FROM xp_events e WHERE e.member=NEW.member
        AND e.kind=CASE r.kind WHEN 'try' THEN 'cycle_try' ELSE 'cycle_finish' END
        AND (substr(e.ref,instr(e.ref,':')+1)=NEW.ref OR
          (SELECT identity FROM xp_game_refs WHERE ref=substr(e.ref,instr(e.ref,':')+1))=
          (SELECT identity FROM xp_game_refs WHERE ref=NEW.ref))))
  ON CONFLICT(member,kind,ref) DO NOTHING;
END;
