DROP TRIGGER require_invite;
DROP TRIGGER register_member;

CREATE TRIGGER register_member AFTER INSERT ON user BEGIN
  INSERT INTO members(id,role,status)
  VALUES(
    NEW.id,
    CASE WHEN NOT EXISTS(SELECT 1 FROM members WHERE role='admin') THEN 'admin' ELSE 'member' END,
    'active'
  );
END;

UPDATE members SET status='active' WHERE status='pending';
