CREATE INDEX member_activity_week ON member_activity(occurred,kind,member,subject);

CREATE TABLE special_missions(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL REFERENCES members(id),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 80),
  description TEXT NOT NULL CHECK(length(description) BETWEEN 1 AND 300),
  metric TEXT NOT NULL CHECK(metric IN ('played','finished','voted','reviewed','cycle')),
  target INTEGER NOT NULL CHECK(target BETWEEN 1 AND 30),
  starts INTEGER NOT NULL,
  ends INTEGER NOT NULL CHECK(ends>starts AND ends-starts<=1209600),
  created INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE INDEX special_missions_period ON special_missions(ends,starts);

CREATE TABLE mission_rewards(
  member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  starts INTEGER NOT NULL,
  earned INTEGER NOT NULL DEFAULT(unixepoch()),
  xp INTEGER NOT NULL CHECK(xp BETWEEN 1 AND 50),
  PRIMARY KEY(member,code,starts)
) WITHOUT ROWID;

CREATE TRIGGER notify_mission_reward AFTER INSERT ON mission_rewards BEGIN
  INSERT INTO notices(member,kind,ref,message)
  VALUES(NEW.member,'mission',NEW.code,'Missão concluída: '||NEW.title);
END;
