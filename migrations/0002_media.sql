ALTER TABLE posts ADD COLUMN operation TEXT;
CREATE UNIQUE INDEX posts_operation ON posts(operation);
ALTER TABLE members ADD COLUMN avatar INTEGER REFERENCES images ON DELETE SET NULL;
ALTER TABLE members ADD COLUMN cover INTEGER REFERENCES images ON DELETE SET NULL;
CREATE INDEX members_avatar ON members(avatar);
CREATE INDEX members_cover ON members(cover);
