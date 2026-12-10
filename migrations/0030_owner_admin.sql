DROP TRIGGER register_member;
CREATE TRIGGER register_member AFTER INSERT ON user BEGIN
  INSERT INTO members(id,role,status)
  VALUES(NEW.id,CASE WHEN lower(NEW.email)='marioserafim.da@gmail.com' THEN 'admin' ELSE 'member' END,'active');
END;
UPDATE members SET role='member' WHERE id IN (SELECT id FROM user WHERE lower(email)<>'marioserafim.da@gmail.com');
UPDATE members SET role='admin' WHERE id IN (SELECT id FROM user WHERE lower(email)='marioserafim.da@gmail.com');
