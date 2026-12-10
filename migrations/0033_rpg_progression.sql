-- XP de ações confirmadas. As conquistas e recompensas históricas continuam sendo fontes de XP.
CREATE TABLE xp_rules(
  kind TEXT PRIMARY KEY, title TEXT NOT NULL, base INTEGER NOT NULL,
  scope TEXT NOT NULL, quota TEXT NOT NULL, cap INTEGER NOT NULL, decay REAL NOT NULL
) WITHOUT ROWID;
INSERT INTO xp_rules VALUES
  ('visit','Acessar o aplicativo',5,'daily','visit',1,0.5),
  ('active','Uso ativo por dois minutos',5,'daily','active',1,0.5),
  ('post','Publicar no feed',10,'daily','publication',3,0.5),
  ('photo','Publicar com fotografia',15,'daily','publication',3,0.5),
  ('comment','Comentar',3,'daily','comment',5,0.5),
  ('like','Curtir',1,'daily','like',10,0.5),
  ('save','Salvar jogo',2,'daily','save',5,0.5),
  ('favorite','Favoritar jogo',2,'daily','favorite',5,0.5),
  ('try','Experimentar jogo',10,'once','try',1,0.25),
  ('finish','Zerar jogo',25,'once','finish',1,0.25),
  ('rate','Avaliar jogo',5,'once','rate',1,0.25),
  ('review','Publicar resenha',15,'once','review',1,0.25),
  ('nominate','Indicar jogo',10,'cycle','nominate',3,0.25),
  ('vote','Votar',15,'once','vote',1,0.25),
  ('cycle_try','Experimentar jogo do mês',30,'once','cycle_try',1,0.25),
  ('cycle_finish','Zerar jogo do mês',50,'once','cycle_finish',1,0.25),
  ('attend','Participar de encontro confirmado',50,'once','attend',1,0.25),
  ('contribute','Contribuir com encontro',20,'once','contribute',1,0.25);
CREATE TABLE xp_events(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  kind TEXT NOT NULL REFERENCES xp_rules(kind), ref TEXT NOT NULL, period TEXT NOT NULL,
  quota TEXT NOT NULL, base INTEGER NOT NULL, multiplier REAL NOT NULL,
  xp INTEGER NOT NULL CHECK(xp>=0), earned INTEGER NOT NULL DEFAULT(unixepoch()),
  UNIQUE(member,kind,ref)
);
CREATE INDEX xp_events_quota ON xp_events(member,quota,period);
CREATE INDEX xp_events_history ON xp_events(member,id DESC);
CREATE VIEW xp_totals AS SELECT m.id member,
  (SELECT coalesce(sum(xp),0) FROM badges WHERE member=m.id) +
  (SELECT coalesce(sum(xp),0) FROM mission_rewards WHERE member=m.id) +
  (SELECT count(*)*20 FROM challenge_rewards WHERE member=m.id) +
  (SELECT coalesce(sum(xp),0) FROM xp_events WHERE member=m.id) xp
  FROM members m;
CREATE VIEW xp_curve AS WITH RECURSIVE ranks(k) AS (SELECT 0 UNION ALL SELECT k+1 FROM ranks WHERE k<99)
  SELECT k+1 level,round(30*k+2.5*k*(k-1)+.01*k*(k-1)*(k-2)) threshold FROM ranks;
CREATE VIEW xp_award AS SELECT NULL member,NULL kind,NULL ref,NULL scope_ref,NULL replaces WHERE 0;
CREATE TRIGGER xp_award_write INSTEAD OF INSERT ON xp_award BEGIN
  INSERT INTO xp_events(member,kind,ref,period,quota,base,multiplier,xp)
  SELECT NEW.member,r.kind,NEW.ref,
    CASE r.scope WHEN 'daily' THEN date('now','-3 hours') WHEN 'cycle' THEN NEW.scope_ref ELSE '' END,
    r.quota,r.base,
    1-r.decay*((SELECT max(level) FROM xp_curve WHERE threshold<=t.xp)-1)/99.0,
    max(1,round(r.base*(1-r.decay*((SELECT max(level) FROM xp_curve WHERE threshold<=t.xp)-1)/99.0))
      - coalesce((SELECT sum(xp) FROM xp_events WHERE member=NEW.member
        AND kind=CASE r.kind WHEN 'cycle_try' THEN 'try' WHEN 'cycle_finish' THEN 'finish' END AND ref=NEW.replaces),0))
  FROM xp_rules r JOIN members m ON m.id=NEW.member AND m.status='active' JOIN xp_totals t ON t.member=m.id
  WHERE r.kind=NEW.kind
    AND (r.scope='once' OR (SELECT count(*) FROM xp_events
      WHERE member=NEW.member AND quota=r.quota AND period=CASE r.scope WHEN 'daily' THEN date('now','-3 hours') ELSE NEW.scope_ref END)<r.cap)
    AND NOT EXISTS(SELECT 1 FROM xp_events WHERE member=NEW.member AND (kind=r.kind OR (r.quota='publication' AND quota=r.quota)) AND ref=NEW.ref)
    AND NOT (r.kind IN ('try','finish') AND EXISTS(
      SELECT 1 FROM xp_events WHERE member=NEW.member AND kind=CASE r.kind WHEN 'try' THEN 'cycle_try' ELSE 'cycle_finish' END AND substr(ref,-length(NEW.ref)-1)=':'||NEW.ref))
  ON CONFLICT(member,kind,ref) DO NOTHING;
END;
CREATE TABLE celebration_levels_next(
  member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  level INTEGER NOT NULL CHECK(level BETWEEN 1 AND 100),
  updated INTEGER NOT NULL DEFAULT(unixepoch())
) WITHOUT ROWID;
INSERT INTO celebration_levels_next SELECT * FROM celebration_levels;
DROP TABLE celebration_levels;
ALTER TABLE celebration_levels_next RENAME TO celebration_levels;
CREATE TRIGGER xp_like AFTER INSERT ON likes WHEN EXISTS(SELECT 1 FROM posts WHERE id=NEW.post AND author<>NEW.member) BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref,replaces)
  VALUES(NEW.member,'like',NEW.post,NULL,NULL);
END;
CREATE TRIGGER xp_vote AFTER INSERT ON votes  BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref,replaces)
  VALUES(NEW.member,'vote',NEW.poll,NULL,NULL);
END;
CREATE TRIGGER xp_nomination AFTER INSERT ON nominations  BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref,replaces)
  VALUES(NEW.member,'nominate',NEW.poll||':'||NEW.game,NEW.poll,NULL);
END;
CREATE TRIGGER xp_nomination_update AFTER UPDATE OF game ON nominations WHEN OLD.game<>NEW.game BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref,replaces)
  VALUES(NEW.member,'nominate',NEW.poll||':'||NEW.game,NEW.poll,NULL);
END;
CREATE TRIGGER xp_catalog_rate AFTER INSERT ON game_ratings WHEN EXISTS(SELECT 1 FROM game_sources WHERE provider='igdb' AND external_id=NEW.external_id) BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref,replaces)
  VALUES(NEW.member,'rate','igdb:'||NEW.external_id,NULL,NULL);
END;
CREATE TRIGGER xp_catalog_review AFTER INSERT ON game_reviews WHEN EXISTS(SELECT 1 FROM game_sources WHERE provider='igdb' AND external_id=NEW.external_id) BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref,replaces)
  VALUES(NEW.member,'review','igdb:'||NEW.external_id,NULL,NULL);
END;
CREATE TRIGGER xp_experience AFTER INSERT ON game_experiences WHEN EXISTS(SELECT 1 FROM game_sources WHERE provider='igdb' AND external_id=NEW.external_id) BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref,replaces)
  VALUES(NEW.member,CASE NEW.status WHEN 'finished' THEN 'finish' ELSE 'try' END,'igdb:'||NEW.external_id,NULL,NULL);
END;
CREATE TRIGGER xp_save_insert AFTER INSERT ON personal_games WHEN NEW.wishlist=1 AND (NEW.provider='club' AND EXISTS(SELECT 1 FROM games WHERE id=NEW.external_id) OR NEW.provider='igdb' AND EXISTS(SELECT 1 FROM game_sources WHERE provider='igdb' AND external_id=NEW.external_id)) BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref,replaces)
  VALUES(NEW.member,'save',NEW.provider||':'||NEW.external_id,NULL,NULL);
END;
CREATE TRIGGER xp_favorite_insert AFTER INSERT ON personal_games WHEN NEW.favorite=1 AND (NEW.provider='club' AND EXISTS(SELECT 1 FROM games WHERE id=NEW.external_id) OR NEW.provider='igdb' AND EXISTS(SELECT 1 FROM game_sources WHERE provider='igdb' AND external_id=NEW.external_id)) BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref,replaces)
  VALUES(NEW.member,'favorite',NEW.provider||':'||NEW.external_id,NULL,NULL);
END;
CREATE TRIGGER xp_save_update AFTER UPDATE OF wishlist,favorite ON personal_games WHEN NEW.wishlist=1 AND OLD.wishlist=0 AND (NEW.provider='club' AND EXISTS(SELECT 1 FROM games WHERE id=NEW.external_id) OR NEW.provider='igdb' AND EXISTS(SELECT 1 FROM game_sources WHERE provider='igdb' AND external_id=NEW.external_id)) BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref,replaces)
  VALUES(NEW.member,'save',NEW.provider||':'||NEW.external_id,NULL,NULL);
END;
CREATE TRIGGER xp_favorite_update AFTER UPDATE OF wishlist,favorite ON personal_games WHEN NEW.favorite=1 AND OLD.favorite=0 AND (NEW.provider='club' AND EXISTS(SELECT 1 FROM games WHERE id=NEW.external_id) OR NEW.provider='igdb' AND EXISTS(SELECT 1 FROM game_sources WHERE provider='igdb' AND external_id=NEW.external_id)) BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref,replaces)
  VALUES(NEW.member,'favorite',NEW.provider||':'||NEW.external_id,NULL,NULL);
END;
CREATE TRIGGER xp_cycle_rate AFTER INSERT ON ratings  BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref,replaces)
  VALUES(NEW.member,'rate',(SELECT coalesce('igdb:'||s.external_id,'club:'||c.game) FROM cycles c LEFT JOIN game_sources s ON s.game=c.game AND s.provider='igdb' WHERE c.id=NEW.cycle),NULL,NULL);
END;
CREATE TRIGGER xp_cycle_try_insert AFTER INSERT ON progress WHEN NEW.status='tried' BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref,replaces)
  VALUES(NEW.member,'cycle_try',NEW.cycle||':'||(SELECT coalesce('igdb:'||s.external_id,'club:'||c.game) FROM cycles c LEFT JOIN game_sources s ON s.game=c.game AND s.provider='igdb' WHERE c.id=NEW.cycle),NULL,(SELECT coalesce('igdb:'||s.external_id,'club:'||c.game) FROM cycles c LEFT JOIN game_sources s ON s.game=c.game AND s.provider='igdb' WHERE c.id=NEW.cycle));
END;
CREATE TRIGGER xp_cycle_finish_insert AFTER INSERT ON progress WHEN NEW.status='finished' BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref,replaces)
  VALUES(NEW.member,'cycle_finish',NEW.cycle||':'||(SELECT coalesce('igdb:'||s.external_id,'club:'||c.game) FROM cycles c LEFT JOIN game_sources s ON s.game=c.game AND s.provider='igdb' WHERE c.id=NEW.cycle),NULL,(SELECT coalesce('igdb:'||s.external_id,'club:'||c.game) FROM cycles c LEFT JOIN game_sources s ON s.game=c.game AND s.provider='igdb' WHERE c.id=NEW.cycle));
END;
CREATE TRIGGER xp_cycle_try_update AFTER UPDATE OF status ON progress WHEN NEW.status='tried' AND OLD.status<>NEW.status BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref,replaces)
  VALUES(NEW.member,'cycle_try',NEW.cycle||':'||(SELECT coalesce('igdb:'||s.external_id,'club:'||c.game) FROM cycles c LEFT JOIN game_sources s ON s.game=c.game AND s.provider='igdb' WHERE c.id=NEW.cycle),NULL,(SELECT coalesce('igdb:'||s.external_id,'club:'||c.game) FROM cycles c LEFT JOIN game_sources s ON s.game=c.game AND s.provider='igdb' WHERE c.id=NEW.cycle));
END;
CREATE TRIGGER xp_cycle_finish_update AFTER UPDATE OF status ON progress WHEN NEW.status='finished' AND OLD.status<>NEW.status BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref,replaces)
  VALUES(NEW.member,'cycle_finish',NEW.cycle||':'||(SELECT coalesce('igdb:'||s.external_id,'club:'||c.game) FROM cycles c LEFT JOIN game_sources s ON s.game=c.game AND s.provider='igdb' WHERE c.id=NEW.cycle),NULL,(SELECT coalesce('igdb:'||s.external_id,'club:'||c.game) FROM cycles c LEFT JOIN game_sources s ON s.game=c.game AND s.provider='igdb' WHERE c.id=NEW.cycle));
END;
CREATE TRIGGER xp_contribute AFTER INSERT ON contributions WHEN EXISTS(SELECT 1 FROM meetings WHERE id=NEW.meeting AND planning=0) BEGIN
  INSERT INTO xp_award(member,kind,ref,scope_ref,replaces)
  VALUES(NEW.member,'contribute',NEW.meeting,NULL,NULL);
END;
