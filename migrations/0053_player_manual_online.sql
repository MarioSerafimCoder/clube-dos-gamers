CREATE TABLE manual_media (
  id TEXT PRIMARY KEY CHECK(length(id)=64),
  mime TEXT NOT NULL CHECK(mime IN ('image/jpeg','image/webp')),
  bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 524288),
  data BLOB NOT NULL CHECK(length(data)=bytes),
  created INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TRIGGER manual_media_quota BEFORE INSERT ON manual_media BEGIN
  SELECT CASE WHEN (SELECT coalesce(sum(bytes),0) FROM manual_media)+NEW.bytes>8388608
    OR (SELECT count(*) FROM manual_media)>=160 THEN raise(ABORT,'manual image quota') END;
END;
CREATE TABLE manual_revisions (
  id TEXT PRIMARY KEY CHECK(length(id)=36),
  document TEXT NOT NULL CHECK(json_valid(document) AND length(CAST(document AS BLOB))<=65536),
  created INTEGER NOT NULL DEFAULT(unixepoch()),
  summary TEXT NOT NULL CHECK(length(summary) BETWEEN 1 AND 200)
);
CREATE TABLE manual_revision_media (
  revision TEXT NOT NULL REFERENCES manual_revisions(id),
  media TEXT NOT NULL REFERENCES manual_media(id),
  PRIMARY KEY(revision, media)
);
CREATE TABLE manual_head (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  draft TEXT REFERENCES manual_revisions(id),
  published TEXT REFERENCES manual_revisions(id),
  published_at INTEGER
);
INSERT INTO manual_head(singleton) VALUES(1);
CREATE TABLE manual_quota (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  day INTEGER NOT NULL,
  used INTEGER NOT NULL CHECK(used>=0)
);
