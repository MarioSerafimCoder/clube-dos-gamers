-- Give only newly created memberships the new default. Existing appearance rows
-- and members without a row are intentionally left untouched.
CREATE TRIGGER new_member_console_theme_default
AFTER INSERT ON members
BEGIN
  INSERT INTO appearance_preferences(member, data)
  VALUES(NEW.id, '{"theme":"retro","consoleTheme":"gameboy","mode":"system","reducedMotion":false,"sound":false,"volume":30,"haptic":false}');
END;
