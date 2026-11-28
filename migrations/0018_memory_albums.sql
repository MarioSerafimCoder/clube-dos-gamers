CREATE TABLE memory_albums(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 80),
  description TEXT NOT NULL DEFAULT '' CHECK(length(description)<=300),
  created INTEGER NOT NULL DEFAULT(unixepoch()),
  operation TEXT NOT NULL UNIQUE
);
CREATE TABLE memory_album_images(
  album INTEGER NOT NULL REFERENCES memory_albums(id) ON DELETE CASCADE,
  image INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  featured INTEGER NOT NULL DEFAULT 0 CHECK(featured IN (0,1)),
  PRIMARY KEY(album,image)
) WITHOUT ROWID;
CREATE INDEX memory_image_albums ON memory_album_images(image);
