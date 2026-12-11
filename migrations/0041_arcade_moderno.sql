UPDATE xp_rules SET base=CASE kind
 WHEN 'comment' THEN 5 WHEN 'try' THEN 15 WHEN 'finish' THEN 30 WHEN 'rate' THEN 10
 WHEN 'review' THEN 25 WHEN 'nominate' THEN 15 WHEN 'cycle_try' THEN 50 WHEN 'cycle_finish' THEN 100
 ELSE base END, decay=CASE WHEN scope='daily' THEN 0.5 ELSE 0.15 END;
DROP TRIGGER new_member_console_theme_default;
CREATE TRIGGER new_member_console_theme_default AFTER INSERT ON members BEGIN
  INSERT INTO appearance_preferences(member,data) VALUES(NEW.id,
    '{"theme":"modern","consoleTheme":null,"mode":"system","reducedMotion":false,"sound":false,"volume":30,"haptic":false}');
END;
