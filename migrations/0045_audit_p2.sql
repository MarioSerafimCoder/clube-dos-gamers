-- Author projection changes share the post stream cursor.
ALTER TABLE feed_changes ADD COLUMN author TEXT;
DROP TRIGGER feed_member_update;
DROP TRIGGER feed_user_name_update;
CREATE TRIGGER feed_member_update AFTER UPDATE OF nickname,avatar ON members
WHEN OLD.nickname IS NOT NEW.nickname OR OLD.avatar IS NOT NEW.avatar BEGIN
  INSERT INTO feed_changes(post,kind,author) VALUES(0,'upsert',NEW.id);
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;
CREATE TRIGGER feed_user_name_update AFTER UPDATE OF name ON user
WHEN OLD.name IS NOT NEW.name BEGIN
  INSERT INTO feed_changes(post,kind,author) VALUES(0,'upsert',NEW.id);
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;
DROP INDEX posts_author;
DROP INDEX posts_game;
DROP INDEX posts_meeting;
DROP INDEX posts_external_game;
CREATE INDEX posts_author ON posts(author,created DESC,id DESC);
CREATE INDEX posts_game ON posts(game,created DESC,id DESC);
CREATE INDEX posts_meeting ON posts(meeting,created DESC,id DESC);
CREATE INDEX posts_external_game ON posts(game_provider,external_game_id,created DESC,id DESC);

-- Keep interactions while removing the title and link to the old list.
CREATE TRIGGER anonymize_unshared_list AFTER UPDATE OF shared ON game_lists WHEN OLD.shared=1 AND NEW.shared=0 BEGIN
  UPDATE posts SET activity_kind='list.archived', activity_ref=NULL, activity_title=NULL,
    body='Uma lista compartilhada foi recolhida.'
  WHERE author=NEW.owner AND activity_kind='list' AND activity_ref='list:'||NEW.id;
END;
CREATE TRIGGER rename_shared_list AFTER UPDATE OF name ON game_lists WHEN NEW.shared=1 AND OLD.name IS NOT NEW.name BEGIN
  UPDATE posts SET activity_title=NEW.name, body='Compartilhou a lista de jogos '||NEW.name||'.'
  WHERE author=NEW.owner AND activity_kind='list' AND activity_ref='list:'||NEW.id;
END;
CREATE TRIGGER anonymize_deleted_list AFTER DELETE ON game_lists BEGIN
  UPDATE posts SET activity_kind='list.archived', activity_ref=NULL, activity_title=NULL,
    body='Uma lista compartilhada foi recolhida.'
  WHERE author=OLD.owner AND activity_kind='list' AND activity_ref='list:'||OLD.id;
END;
UPDATE posts SET activity_kind='list.archived', activity_ref=NULL, activity_title=NULL,
  body='Uma lista compartilhada foi recolhida.'
WHERE activity_kind='list' AND NOT EXISTS(
  SELECT 1 FROM game_lists l WHERE l.id=CAST(substr(posts.activity_ref,6) AS INTEGER)
    AND l.owner=posts.author AND l.shared=1
);
ALTER TABLE posts ADD COLUMN operation_signature TEXT;
ALTER TABLE posts ADD COLUMN client_operation TEXT;
CREATE UNIQUE INDEX posts_client_operation ON posts(author,client_operation) WHERE client_operation IS NOT NULL;
ALTER TABLE images ADD COLUMN thumb_start INTEGER CHECK(thumb_start>0);
ALTER TABLE images ADD COLUMN thumb_length INTEGER CHECK(thumb_length BETWEEN 1 AND 32768);
ALTER TABLE catalog_resolution ADD COLUMN lease_token TEXT;
CREATE TABLE lobby_quota_reservation(
  singleton INTEGER PRIMARY KEY CHECK(singleton=1), account TEXT NOT NULL, checked INTEGER NOT NULL, reserved INTEGER NOT NULL
);
