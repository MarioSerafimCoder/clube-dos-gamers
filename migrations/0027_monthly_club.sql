ALTER TABLE polls ADD COLUMN month TEXT;
ALTER TABLE polls ADD COLUMN finalists TEXT;
ALTER TABLE polls ADD COLUMN drawn_at INTEGER;
ALTER TABLE polls ADD COLUMN draw_state TEXT CHECK(draw_state IN ('complete','needs_admin','preserved'));
CREATE UNIQUE INDEX polls_month ON polls(month) WHERE month IS NOT NULL;
CREATE INDEX nominations_by_member ON nominations(poll,member);

ALTER TABLE meetings ADD COLUMN planning INTEGER NOT NULL DEFAULT 0 CHECK(planning IN (0,1));
ALTER TABLE meetings ADD COLUMN planning_month TEXT;
CREATE UNIQUE INDEX meetings_planning_month ON meetings(planning_month) WHERE planning_month IS NOT NULL;

CREATE TRIGGER official_poll_open AFTER INSERT ON polls WHEN NEW.month IS NOT NULL BEGIN
  INSERT INTO posts(author,body,activity_kind,activity_ref,activity_title)
  SELECT id,'As indicações para o jogo de '||NEW.month||' estão abertas. Escolha até três jogos para o próximo sorteio.','poll.open','poll:'||NEW.month,NEW.title
  FROM members WHERE role='admin' AND status='active' ORDER BY id LIMIT 1
  ON CONFLICT DO NOTHING;
END;

CREATE TRIGGER official_cycle_winner AFTER INSERT ON cycles BEGIN
  INSERT INTO posts(author,body,game,activity_kind,activity_ref,activity_title)
  SELECT members.id,'O jogo do mês de '||NEW.month||' foi escolhido: '||g.title||'.',NEW.game,'cycle.winner','cycle:'||NEW.month,g.title
  FROM members CROSS JOIN games g WHERE members.role='admin' AND members.status='active' AND g.id=NEW.game ORDER BY members.id LIMIT 1
  ON CONFLICT DO NOTHING;
END;

CREATE TRIGGER official_meeting_plan AFTER INSERT ON meetings WHEN NEW.planning=1 BEGIN
  INSERT INTO posts(author,body,meeting,activity_kind,activity_ref,activity_title)
  SELECT id,'A enquete de disponibilidade para o encontro de '||NEW.planning_month||' está aberta.',NEW.id,'meeting.plan','meeting-plan:'||NEW.planning_month,NEW.title
  FROM members WHERE role='admin' AND status='active' ORDER BY id LIMIT 1
  ON CONFLICT DO NOTHING;
END;

CREATE TRIGGER official_meeting_confirmation AFTER UPDATE OF planning ON meetings
WHEN OLD.planning=1 AND NEW.planning=0 BEGIN
  INSERT INTO posts(author,body,meeting,activity_kind,activity_ref,activity_title)
  SELECT id,'O encontro "'||NEW.title||'" foi confirmado para '||datetime(NEW.starts,'unixepoch')||' em '||NEW.location||'.',NEW.id,'meeting.confirmed','meeting-confirmed:'||NEW.id,NEW.title
  FROM members WHERE role='admin' AND status='active' ORDER BY id LIMIT 1
  ON CONFLICT DO NOTHING;
END;

CREATE TRIGGER notify_draw_attention AFTER UPDATE OF draw_state ON polls
WHEN OLD.draw_state IS NULL AND NEW.draw_state='needs_admin' BEGIN
  INSERT INTO notices(member,kind,ref,message)
  SELECT id,'admin',NEW.id,'O sorteio de '||NEW.month||' não tinha candidatos. A intervenção administrativa é necessária.'
  FROM members WHERE role='admin' AND status='active';
END;

INSERT INTO polls(title,opens,closes,month)
SELECT 'Próximo jogo: '||strftime('%m/%Y','now','-3 hours','start of month','+1 month'),
  unixepoch(),unixepoch('now','start of month','+1 month','+1 day','+3 hours'),
  strftime('%Y-%m','now','-3 hours','start of month','+1 month')
WHERE NOT EXISTS (
  SELECT 1 FROM polls WHERE month=strftime('%Y-%m','now','-3 hours','start of month','+1 month')
)
AND EXISTS(SELECT 1 FROM members WHERE role='admin' AND status='active');
