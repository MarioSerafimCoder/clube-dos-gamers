ALTER TABLE posts ADD COLUMN activity_kind TEXT;
ALTER TABLE posts ADD COLUMN activity_ref TEXT;
ALTER TABLE posts ADD COLUMN activity_title TEXT;
CREATE UNIQUE INDEX posts_activity_dedupe ON posts(author,activity_kind,activity_ref) WHERE activity_kind IS NOT NULL;
ALTER TABLE comments ADD COLUMN parent INTEGER REFERENCES comments(id) ON DELETE CASCADE;
ALTER TABLE comments ADD COLUMN operation TEXT;
CREATE INDEX comments_parent ON comments(post,parent,id);
CREATE UNIQUE INDEX comments_operation ON comments(operation) WHERE operation IS NOT NULL;
CREATE TABLE social_activity_preferences(
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('catalog.playing','catalog.finished','cycle.played','cycle.finished','achievement','mission','challenge','level','list','meeting')),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
  updated INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY(member,kind)
) WITHOUT ROWID;
INSERT INTO social_activity_preferences(member,kind)
SELECT m.id,k.value FROM members m CROSS JOIN json_each('["catalog.playing","catalog.finished","cycle.played","cycle.finished","achievement","mission","challenge","level","list","meeting"]') k;
CREATE TRIGGER social_preferences_new_member AFTER INSERT ON members BEGIN
  INSERT INTO social_activity_preferences(member,kind) SELECT NEW.id,value FROM json_each('["catalog.playing","catalog.finished","cycle.played","cycle.finished","achievement","mission","challenge","level","list","meeting"]');
END;
CREATE TABLE post_reactions(
  post INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('nostalgia','masterpiece','respect','challenge')),
  created INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY(post,member)
) WITHOUT ROWID;
CREATE INDEX post_reactions_post ON post_reactions(post,kind,created DESC);
CREATE TABLE comment_reactions(
  comment INTEGER NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('nostalgia','masterpiece','respect','challenge')),
  created INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY(comment,member)
) WITHOUT ROWID;
CREATE INDEX comment_reactions_comment ON comment_reactions(comment,kind,created DESC);
CREATE TABLE comment_mentions(
  comment INTEGER NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  PRIMARY KEY(comment,member)
) WITHOUT ROWID;
CREATE TABLE saved_posts(
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  post INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY(member,post)
) WITHOUT ROWID;
CREATE INDEX saved_posts_recent ON saved_posts(member,created DESC);
CREATE TABLE celebration_events(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('achievement','mission','challenge','level','cosmetic')),
  ref TEXT NOT NULL,
  title TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  xp INTEGER NOT NULL DEFAULT 0 CHECK(xp>=0),
  created INTEGER NOT NULL DEFAULT(unixepoch()),
  acknowledged INTEGER NOT NULL DEFAULT 0 CHECK(acknowledged IN (0,1)),
  claimant TEXT,
  claim_until INTEGER NOT NULL DEFAULT 0,
  UNIQUE(member,kind,ref)
);
CREATE INDEX celebration_pending ON celebration_events(member,acknowledged,id);
CREATE TABLE celebration_levels(
  member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  level INTEGER NOT NULL CHECK(level BETWEEN 1 AND 20),
  updated INTEGER NOT NULL DEFAULT(unixepoch())
) WITHOUT ROWID;
CREATE TRIGGER celebrate_badge AFTER INSERT ON badges WHEN NEW.xp>0 BEGIN
  INSERT INTO celebration_events(member,kind,ref,title,details,xp)
  SELECT NEW.member,'achievement',NEW.code,title,'',NEW.xp FROM achievements WHERE code=NEW.code
  ON CONFLICT(member,kind,ref) DO NOTHING;
END;
CREATE TRIGGER celebrate_mission AFTER INSERT ON mission_rewards BEGIN
  INSERT INTO celebration_events(member,kind,ref,title,details,xp)
  VALUES(NEW.member,'mission',NEW.code||':'||NEW.starts,NEW.title,'Missão concluída',NEW.xp)
  ON CONFLICT(member,kind,ref) DO NOTHING;
END;
CREATE TRIGGER celebrate_challenge AFTER INSERT ON challenge_rewards BEGIN
  INSERT INTO celebration_events(member,kind,ref,title,details,xp)
  SELECT NEW.member,'challenge',CAST(NEW.challenge AS TEXT),c.title,'Desafio confirmado',20 FROM challenges c WHERE c.id=NEW.challenge
  ON CONFLICT(member,kind,ref) DO NOTHING;
END;
CREATE TRIGGER social_catalog_activity AFTER INSERT ON member_activity
WHEN NEW.kind IN ('catalog.finished') AND EXISTS(SELECT 1 FROM social_activity_preferences WHERE member=NEW.member AND kind=NEW.kind AND enabled=1) BEGIN
  INSERT INTO posts(author,body,game,activity_kind,activity_ref,activity_title)
  SELECT NEW.member,'Zerou '||g.title||'.',g.id,NEW.kind,NEW.kind||':'||NEW.subject,g.title
  FROM game_sources s JOIN games g ON g.id=s.game WHERE s.provider='igdb' AND s.external_id=NEW.subject
  ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER social_cycle_activity AFTER INSERT ON member_activity
WHEN NEW.kind IN ('cycle.played','cycle.finished') AND EXISTS(SELECT 1 FROM social_activity_preferences WHERE member=NEW.member AND kind=NEW.kind AND enabled=1) BEGIN
  INSERT INTO posts(author,body,game,activity_kind,activity_ref,activity_title)
  SELECT NEW.member,CASE NEW.kind WHEN 'cycle.finished' THEN 'Zerou o jogo do mês: ' ELSE 'Começou o jogo do mês: ' END||g.title||'.',g.id,NEW.kind,NEW.kind||':'||NEW.subject,g.title
  FROM cycles c JOIN games g ON g.id=c.game WHERE c.id=NEW.subject
  ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER social_badge_activity AFTER INSERT ON badges WHEN NEW.xp>0 AND EXISTS(SELECT 1 FROM social_activity_preferences WHERE member=NEW.member AND kind='achievement' AND enabled=1) BEGIN
  INSERT INTO posts(author,body,activity_kind,activity_ref,activity_title)
  SELECT NEW.member,'Desbloqueou a conquista '||a.title||'.','achievement','achievement:'||NEW.code,a.title FROM achievements a WHERE a.code=NEW.code
  ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER social_mission_activity AFTER INSERT ON mission_rewards WHEN EXISTS(SELECT 1 FROM social_activity_preferences WHERE member=NEW.member AND kind='mission' AND enabled=1) BEGIN
  INSERT INTO posts(author,body,activity_kind,activity_ref,activity_title)
  VALUES(NEW.member,'Concluiu a missão '||NEW.title||'.','mission','mission:'||NEW.code||':'||NEW.starts,NEW.title)
  ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER social_challenge_activity AFTER INSERT ON challenge_rewards WHEN EXISTS(SELECT 1 FROM social_activity_preferences WHERE member=NEW.member AND kind='challenge' AND enabled=1) BEGIN
  INSERT INTO posts(author,body,activity_kind,activity_ref,activity_title)
  SELECT NEW.member,'Concluiu o desafio '||c.title||'.','challenge','challenge:'||NEW.challenge,c.title FROM challenges c WHERE c.id=NEW.challenge
  ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER social_challenge_started AFTER INSERT ON challenges WHEN EXISTS(SELECT 1 FROM social_activity_preferences WHERE member=NEW.owner AND kind='challenge' AND enabled=1) BEGIN
  INSERT INTO posts(author,body,activity_kind,activity_ref,activity_title)
  VALUES(NEW.owner,'Criou um desafio para o clube: '||NEW.title||'.','challenge','challenge-start:'||NEW.id,NEW.title)
  ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER social_list_shared_insert AFTER INSERT ON game_lists WHEN NEW.shared=1 AND EXISTS(SELECT 1 FROM social_activity_preferences WHERE member=NEW.owner AND kind='list' AND enabled=1) BEGIN
  INSERT INTO posts(author,body,activity_kind,activity_ref,activity_title)
  VALUES(NEW.owner,'Compartilhou a lista de jogos '||NEW.name||'.','list','list:'||NEW.id,NEW.name)
  ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER social_list_shared_update AFTER UPDATE OF shared ON game_lists WHEN OLD.shared=0 AND NEW.shared=1 AND EXISTS(SELECT 1 FROM social_activity_preferences WHERE member=NEW.owner AND kind='list' AND enabled=1) BEGIN
  INSERT INTO posts(author,body,activity_kind,activity_ref,activity_title)
  VALUES(NEW.owner,'Compartilhou a lista de jogos '||NEW.name||'.','list','list:'||NEW.id,NEW.name)
  ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER social_meeting_rsvp_insert AFTER INSERT ON attendance WHEN NEW.status='yes' AND EXISTS(SELECT 1 FROM social_activity_preferences WHERE member=NEW.member AND kind='meeting' AND enabled=1) BEGIN
  INSERT INTO posts(author,body,meeting,activity_kind,activity_ref,activity_title)
  SELECT NEW.member,'Confirmou presença no encontro '||m.title||'.',m.id,'meeting','meeting:'||m.id,m.title FROM meetings m WHERE m.id=NEW.meeting
  ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER social_meeting_rsvp_update AFTER UPDATE OF status ON attendance WHEN OLD.status IS NOT NEW.status AND NEW.status='yes' AND EXISTS(SELECT 1 FROM social_activity_preferences WHERE member=NEW.member AND kind='meeting' AND enabled=1) BEGIN
  INSERT INTO posts(author,body,meeting,activity_kind,activity_ref,activity_title)
  SELECT NEW.member,'Confirmou presença no encontro '||m.title||'.',m.id,'meeting','meeting:'||m.id,m.title FROM meetings m WHERE m.id=NEW.meeting
  ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER social_playing_now_insert AFTER INSERT ON personal_games
WHEN NEW.status='playing' AND EXISTS(SELECT 1 FROM social_activity_preferences WHERE member=NEW.member AND kind='catalog.playing' AND enabled=1) BEGIN
  INSERT INTO posts(author,body,game,game_provider,external_game_id,activity_kind,activity_ref,activity_title)
  SELECT NEW.member,'Começou a jogar '||g.title||'.',g.id,'igdb',NEW.external_id,'catalog.playing','catalog.playing:'||NEW.external_id,g.title
  FROM game_sources s JOIN games g ON g.id=s.game WHERE s.provider=NEW.provider AND s.external_id=NEW.external_id
  ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER social_playing_now_update AFTER UPDATE OF status ON personal_games
WHEN OLD.status IS NOT NEW.status AND NEW.status='playing' AND EXISTS(SELECT 1 FROM social_activity_preferences WHERE member=NEW.member AND kind='catalog.playing' AND enabled=1) BEGIN
  INSERT INTO posts(author,body,game,game_provider,external_game_id,activity_kind,activity_ref,activity_title)
  SELECT NEW.member,'Começou a jogar '||g.title||'.',g.id,'igdb',NEW.external_id,'catalog.playing','catalog.playing:'||NEW.external_id,g.title
  FROM game_sources s JOIN games g ON g.id=s.game WHERE s.provider=NEW.provider AND s.external_id=NEW.external_id
  ON CONFLICT DO NOTHING;
END;
DROP TRIGGER notify_comment;
CREATE TRIGGER notify_comment AFTER INSERT ON comments BEGIN
  INSERT INTO notices(member,kind,ref) SELECT author,'comment',NEW.post FROM posts WHERE id=NEW.post AND author<>NEW.author;
END;
CREATE TRIGGER notify_comment_reply AFTER INSERT ON comments WHEN NEW.parent IS NOT NULL BEGIN
  INSERT INTO notices(member,kind,ref,message)
  SELECT c.author,'comment',NEW.post||':'||NEW.id,'Nova resposta ao seu comentário.' FROM comments c JOIN posts p ON p.id=NEW.post
  WHERE c.id=NEW.parent AND c.author<>NEW.author AND c.author<>p.author;
END;
CREATE TRIGGER notify_comment_mention AFTER INSERT ON comment_mentions BEGIN
  INSERT INTO notices(member,kind,ref,message)
  SELECT NEW.member,'mention',p.id||':'||NEW.comment,'Você foi mencionado em um comentário.'
  FROM comments c JOIN posts p ON p.id=c.post WHERE c.id=NEW.comment AND NEW.member<>c.author;
END;
