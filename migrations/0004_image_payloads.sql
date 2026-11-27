CREATE TABLE IF NOT EXISTS image_payloads(
  image INTEGER PRIMARY KEY REFERENCES images(id) ON DELETE CASCADE,
  mime TEXT NOT NULL CHECK(mime IN ('image/jpeg','image/webp')),
  bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 524288),
  data BLOB NOT NULL CHECK(length(data)=bytes)
);
CREATE VIEW IF NOT EXISTS image_usage AS
SELECT i.id,i.owner,coalesce(p.bytes,i.bytes) bytes
FROM images i LEFT JOIN image_payloads p ON p.image=i.id;
DROP TRIGGER IF EXISTS image_quota;
CREATE TRIGGER image_quota BEFORE INSERT ON images WHEN
 (SELECT coalesce(sum(bytes),0) FROM image_usage)+NEW.bytes>67108864 OR
 (SELECT coalesce(sum(bytes),0) FROM image_usage WHERE owner=NEW.owner)+NEW.bytes>8388608
 BEGIN SELECT RAISE(ABORT,'image quota'); END;
CREATE TRIGGER IF NOT EXISTS image_payload_quota BEFORE INSERT ON image_payloads WHEN
 (SELECT coalesce(sum(bytes),0) FROM image_usage WHERE id<>NEW.image)+NEW.bytes>67108864 OR
 (SELECT coalesce(sum(bytes),0) FROM image_usage WHERE id<>NEW.image AND owner=(SELECT owner FROM images WHERE id=NEW.image))+NEW.bytes>8388608
 BEGIN SELECT RAISE(ABORT,'image quota'); END;
