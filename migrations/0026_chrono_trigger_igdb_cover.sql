UPDATE games
SET details=json_set(details,'$.cover','https://images.igdb.com/igdb/image/upload/t_cover_big/co3plw.jpg')
WHERE id=(
  SELECT id FROM games
  WHERE lower(title)='chrono trigger'
    AND platform='Super Nintendo'
    AND year=1995
    AND json_extract(details,'$.cover')='https://cdn.mobygames.com/0c294ffe-aba0-11ed-b042-02420a00019f.webp'
  ORDER BY id
  LIMIT 1
);
