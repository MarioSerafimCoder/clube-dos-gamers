-- Uma cópia por edição, compartilhada pelos titulares. Os códigos e as posses ficam separados.
CREATE TABLE collectible_art (
  edition INTEGER PRIMARY KEY REFERENCES collectible_editions(edition),
  front TEXT NOT NULL,
  back TEXT NOT NULL,
  front_data TEXT NOT NULL CHECK(length(front_data) BETWEEN 16 AND 477868),
  back_data TEXT NOT NULL CHECK(length(back_data) BETWEEN 16 AND 477868),
  bytes INTEGER GENERATED ALWAYS AS (length(front_data)+length(back_data)) STORED
);
CREATE TRIGGER collectible_art_insert_limit AFTER INSERT ON collectible_art
WHEN (SELECT sum(bytes) FROM collectible_art)>67108864
BEGIN SELECT raise(ABORT,'collectible image quota'); END;
CREATE TRIGGER collectible_art_update_limit AFTER UPDATE ON collectible_art
WHEN (SELECT sum(bytes) FROM collectible_art)>67108864
BEGIN SELECT raise(ABORT,'collectible image quota'); END;
