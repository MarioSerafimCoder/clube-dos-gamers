-- Preserve every existing member and session. Only future accounts are pending.
DROP TRIGGER register_member;
CREATE TRIGGER register_member AFTER INSERT ON user BEGIN
  INSERT INTO members(id,role,status)
  VALUES(NEW.id,CASE WHEN lower(NEW.email)='marioserafim.da@gmail.com' THEN 'admin' ELSE 'member' END,'pending');
END;
