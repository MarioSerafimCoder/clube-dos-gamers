-- Shared chronological feed, versioned cache and incremental change log.
-- Existing posts and interactions are preserved; the log starts from the current feed.
CREATE INDEX IF NOT EXISTS idx_feed_chronological ON posts(created DESC,id DESC);
DROP INDEX IF EXISTS feed_order;
ALTER TABLE images ADD COLUMN cache_token TEXT NOT NULL DEFAULT '';

CREATE TABLE feed_state(
  id INTEGER PRIMARY KEY CHECK(id=1),
  revision INTEGER NOT NULL DEFAULT 0,
  cleaned_at INTEGER NOT NULL DEFAULT 0
);
INSERT INTO feed_state(id,revision) VALUES(1,0);

CREATE TABLE feed_changes(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('upsert','delete')),
  created INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TRIGGER feed_posts_insert AFTER INSERT ON posts BEGIN
  INSERT INTO feed_changes(post,kind) VALUES(NEW.id,'upsert');
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;
CREATE TRIGGER feed_posts_update AFTER UPDATE ON posts BEGIN
  INSERT INTO feed_changes(post,kind) VALUES(NEW.id,'upsert');
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;
CREATE TRIGGER feed_posts_delete AFTER DELETE ON posts BEGIN
  INSERT INTO feed_changes(post,kind) VALUES(OLD.id,'delete');
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;

CREATE TRIGGER feed_likes_insert AFTER INSERT ON likes BEGIN
  INSERT INTO feed_changes(post,kind) VALUES(NEW.post,'upsert');
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;
CREATE TRIGGER feed_likes_delete AFTER DELETE ON likes BEGIN
  INSERT INTO feed_changes(post,kind) VALUES(OLD.post,'upsert');
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;
CREATE TRIGGER feed_reactions_insert AFTER INSERT ON post_reactions BEGIN
  INSERT INTO feed_changes(post,kind) VALUES(NEW.post,'upsert');
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;
CREATE TRIGGER feed_reactions_update AFTER UPDATE ON post_reactions BEGIN
  INSERT INTO feed_changes(post,kind) VALUES(NEW.post,'upsert');
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;
CREATE TRIGGER feed_reactions_delete AFTER DELETE ON post_reactions BEGIN
  INSERT INTO feed_changes(post,kind) VALUES(OLD.post,'upsert');
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;
CREATE TRIGGER feed_comments_insert AFTER INSERT ON comments BEGIN
  INSERT INTO feed_changes(post,kind) VALUES(NEW.post,'upsert');
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;
CREATE TRIGGER feed_comments_delete AFTER DELETE ON comments BEGIN
  INSERT INTO feed_changes(post,kind) VALUES(OLD.post,'upsert');
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;

CREATE TRIGGER feed_images_link AFTER UPDATE OF post ON images
WHEN OLD.post IS NOT NEW.post AND (OLD.post IS NOT NULL OR NEW.post IS NOT NULL) BEGIN
  INSERT INTO feed_changes(post,kind) VALUES(coalesce(NEW.post,OLD.post),'upsert');
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;
CREATE TRIGGER feed_mentions_insert AFTER INSERT ON mentions BEGIN
  INSERT INTO feed_changes(post,kind) VALUES(NEW.post,'upsert');
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;
CREATE TRIGGER feed_mentions_delete AFTER DELETE ON mentions BEGIN
  INSERT INTO feed_changes(post,kind) VALUES(OLD.post,'upsert');
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;
CREATE TRIGGER feed_review_insert AFTER INSERT ON game_reviews BEGIN
  INSERT INTO feed_changes(post,kind) VALUES(NEW.post,'upsert');
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;
CREATE TRIGGER feed_review_update AFTER UPDATE ON game_reviews BEGIN
  INSERT INTO feed_changes(post,kind) VALUES(NEW.post,'upsert');
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;
CREATE TRIGGER feed_review_delete AFTER DELETE ON game_reviews BEGIN
  INSERT INTO feed_changes(post,kind) VALUES(OLD.post,'upsert');
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;

-- Author details are shown on every feed card. Record revisions for that member's posts.
CREATE TRIGGER feed_member_update AFTER UPDATE OF nickname,profile,avatar,character ON members
WHEN (OLD.nickname IS NOT NEW.nickname OR OLD.profile IS NOT NEW.profile OR OLD.avatar IS NOT NEW.avatar OR OLD.character IS NOT NEW.character)
  AND EXISTS(SELECT 1 FROM posts WHERE author=NEW.id) BEGIN
  INSERT INTO feed_changes(post,kind) SELECT id,'upsert' FROM posts WHERE author=NEW.id;
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;
CREATE TRIGGER feed_user_name_update AFTER UPDATE OF name ON user
WHEN OLD.name IS NOT NEW.name AND EXISTS(SELECT 1 FROM posts WHERE author=NEW.id) BEGIN
  INSERT INTO feed_changes(post,kind) SELECT id,'upsert' FROM posts WHERE author=NEW.id;
  UPDATE feed_state SET revision=last_insert_rowid() WHERE id=1;
END;
