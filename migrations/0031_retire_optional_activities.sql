-- Evolução 10: preserve records, XP and earned badges; stop retired producers.
DROP TRIGGER IF EXISTS notify_mission_reward;
DROP TRIGGER IF EXISTS notify_challenge_confirmation;
DROP TRIGGER IF EXISTS notify_special_mission;
DROP TRIGGER IF EXISTS celebrate_mission;
DROP TRIGGER IF EXISTS celebrate_challenge;
DROP TRIGGER IF EXISTS social_mission_activity;
DROP TRIGGER IF EXISTS social_challenge_activity;
DROP TRIGGER IF EXISTS social_challenge_started;
DROP TRIGGER IF EXISTS queue_special_progress;
