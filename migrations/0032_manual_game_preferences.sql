-- Expand the existing preference key without adding a parallel store.
DROP TRIGGER IF EXISTS social_playing_now_insert;
DROP TRIGGER IF EXISTS social_playing_now_update;
CREATE TABLE personal_games_next(
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK(provider IN ('igdb','club')),
  external_id INTEGER NOT NULL CHECK(external_id>0),
  status TEXT CHECK(status IN ('want','playing','played','finished','paused','abandoned')),
  wishlist INTEGER NOT NULL DEFAULT 0 CHECK(wishlist IN (0,1)),
  favorite INTEGER NOT NULL DEFAULT 0 CHECK(favorite IN (0,1)),
  updated INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY(member,provider,external_id)
);
INSERT INTO personal_games_next SELECT member,provider,external_id,status,wishlist,favorite,updated FROM personal_games;
DROP TABLE personal_games;
ALTER TABLE personal_games_next RENAME TO personal_games;
CREATE INDEX personal_games_catalog ON personal_games(provider,external_id,member);
CREATE INDEX personal_games_favorites ON personal_games(member,updated DESC) WHERE favorite=1;
CREATE INDEX personal_games_wishlist ON personal_games(member,updated DESC) WHERE wishlist=1;
CREATE TRIGGER personal_club_game_cleanup AFTER DELETE ON games BEGIN
  DELETE FROM personal_games WHERE provider='club' AND external_id=OLD.id;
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
