-- Development-only seed: players, "looking to play" posts and open matches (launch-polish contract section 5).
--
-- A Flyway afterMigrate callback in db/dev-seed, so it runs after every migrate of the dev profile only
-- (application-dev.yml adds classpath:db/dev-seed to spring.flyway.locations; production and the test profile never
-- load this folder). It runs on every dev start-up so that posts and matches stay in the near future, and it is
-- idempotent: existing seed rows are kept (or refreshed in place) and only missing or stale ones are written.
-- Times are relative to the database clock (CURRENT_TIMESTAMP + INTERVAL), never fixed dates.
--
-- Every account uses the shared development password documented in docs/runbooks/dev-seed-accounts.md. Only its
-- BCrypt hash (cost 12, the encoder of SecurityConfiguration) is stored here. Never a real password.
-- Emails use the reserved .test domain, so nothing can ever be delivered to them.

-- 1. Players: verified accounts with public profiles and sports.
INSERT INTO users (id, email, email_normalized, password_hash, email_verified, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e001' AS UUID), 'arber_tr@dev.ekipa.test', 'arber_tr@dev.ekipa.test', '$2a$12$BeVRlIAi1jnV3ZirADgvEOURqSikHoB.4w22E1n3L3c4LT/Zm/s5y', TRUE, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e001' AS UUID) OR email_normalized = 'arber_tr@dev.ekipa.test');
INSERT INTO player_profiles
    (user_id, username, username_normalized, display_name, city, bio, locale, visibility, created_at, updated_at)
SELECT CAST('00000000-0000-4000-8000-00000000e001' AS UUID), 'arber_tr', 'arber_tr', 'Arbër Hoxha', 'Tirana', 'Luaj futboll çdo javë, kërkoj ekip.', 'sq', 'PUBLIC', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e001' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_profiles WHERE user_id = CAST('00000000-0000-4000-8000-00000000e001' AS UUID) OR username_normalized = 'arber_tr');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e001' AS UUID), 'football', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e001' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e001' AS UUID) AND activity_slug = 'football');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e001' AS UUID), 'basketball', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e001' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e001' AS UUID) AND activity_slug = 'basketball');
INSERT INTO users (id, email, email_normalized, password_hash, email_verified, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e002' AS UUID), 'elira_tr@dev.ekipa.test', 'elira_tr@dev.ekipa.test', '$2a$12$BeVRlIAi1jnV3ZirADgvEOURqSikHoB.4w22E1n3L3c4LT/Zm/s5y', TRUE, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e002' AS UUID) OR email_normalized = 'elira_tr@dev.ekipa.test');
INSERT INTO player_profiles
    (user_id, username, username_normalized, display_name, city, bio, locale, visibility, created_at, updated_at)
SELECT CAST('00000000-0000-4000-8000-00000000e002' AS UUID), 'elira_tr', 'elira_tr', 'Elira Dervishi', 'Tirana', 'Volejboll dhe tenis në fundjavë.', 'sq', 'PUBLIC', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e002' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_profiles WHERE user_id = CAST('00000000-0000-4000-8000-00000000e002' AS UUID) OR username_normalized = 'elira_tr');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e002' AS UUID), 'volleyball', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e002' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e002' AS UUID) AND activity_slug = 'volleyball');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e002' AS UUID), 'tennis', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e002' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e002' AS UUID) AND activity_slug = 'tennis');
INSERT INTO users (id, email, email_normalized, password_hash, email_verified, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e003' AS UUID), 'klea_tr@dev.ekipa.test', 'klea_tr@dev.ekipa.test', '$2a$12$BeVRlIAi1jnV3ZirADgvEOURqSikHoB.4w22E1n3L3c4LT/Zm/s5y', TRUE, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e003' AS UUID) OR email_normalized = 'klea_tr@dev.ekipa.test');
INSERT INTO player_profiles
    (user_id, username, username_normalized, display_name, city, bio, locale, visibility, created_at, updated_at)
SELECT CAST('00000000-0000-4000-8000-00000000e003' AS UUID), 'klea_tr', 'klea_tr', 'Klea Mema', 'Tirana', 'Weekend padel, casual football.', 'en', 'PUBLIC', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e003' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_profiles WHERE user_id = CAST('00000000-0000-4000-8000-00000000e003' AS UUID) OR username_normalized = 'klea_tr');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e003' AS UUID), 'football', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e003' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e003' AS UUID) AND activity_slug = 'football');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e003' AS UUID), 'padel', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e003' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e003' AS UUID) AND activity_slug = 'padel');
INSERT INTO users (id, email, email_normalized, password_hash, email_verified, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e004' AS UUID), 'drilon_pr@dev.ekipa.test', 'drilon_pr@dev.ekipa.test', '$2a$12$BeVRlIAi1jnV3ZirADgvEOURqSikHoB.4w22E1n3L3c4LT/Zm/s5y', TRUE, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e004' AS UUID) OR email_normalized = 'drilon_pr@dev.ekipa.test');
INSERT INTO player_profiles
    (user_id, username, username_normalized, display_name, city, bio, locale, visibility, created_at, updated_at)
SELECT CAST('00000000-0000-4000-8000-00000000e004' AS UUID), 'drilon_pr', 'drilon_pr', 'Drilon Berisha', 'Prishtina', 'Futboll dhe CS2 në mbrëmje.', 'sq', 'PUBLIC', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e004' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_profiles WHERE user_id = CAST('00000000-0000-4000-8000-00000000e004' AS UUID) OR username_normalized = 'drilon_pr');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e004' AS UUID), 'football', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e004' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e004' AS UUID) AND activity_slug = 'football');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e004' AS UUID), 'counter-strike-2', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e004' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e004' AS UUID) AND activity_slug = 'counter-strike-2');
INSERT INTO users (id, email, email_normalized, password_hash, email_verified, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e005' AS UUID), 'vlora_pr@dev.ekipa.test', 'vlora_pr@dev.ekipa.test', '$2a$12$BeVRlIAi1jnV3ZirADgvEOURqSikHoB.4w22E1n3L3c4LT/Zm/s5y', TRUE, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e005' AS UUID) OR email_normalized = 'vlora_pr@dev.ekipa.test');
INSERT INTO player_profiles
    (user_id, username, username_normalized, display_name, city, bio, locale, visibility, created_at, updated_at)
SELECT CAST('00000000-0000-4000-8000-00000000e005' AS UUID), 'vlora_pr', 'vlora_pr', 'Vlora Gashi', 'Prishtina', 'Streetball 3v3, any level.', 'en', 'PUBLIC', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e005' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_profiles WHERE user_id = CAST('00000000-0000-4000-8000-00000000e005' AS UUID) OR username_normalized = 'vlora_pr');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e005' AS UUID), 'basketball', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e005' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e005' AS UUID) AND activity_slug = 'basketball');
INSERT INTO users (id, email, email_normalized, password_hash, email_verified, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e006' AS UUID), 'blerim_pr@dev.ekipa.test', 'blerim_pr@dev.ekipa.test', '$2a$12$BeVRlIAi1jnV3ZirADgvEOURqSikHoB.4w22E1n3L3c4LT/Zm/s5y', TRUE, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e006' AS UUID) OR email_normalized = 'blerim_pr@dev.ekipa.test');
INSERT INTO player_profiles
    (user_id, username, username_normalized, display_name, city, bio, locale, visibility, created_at, updated_at)
SELECT CAST('00000000-0000-4000-8000-00000000e006' AS UUID), 'blerim_pr', 'blerim_pr', 'Blerim Morina', 'Prishtina', 'Pingpong pas punës.', 'sq', 'PUBLIC', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e006' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_profiles WHERE user_id = CAST('00000000-0000-4000-8000-00000000e006' AS UUID) OR username_normalized = 'blerim_pr');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e006' AS UUID), 'football', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e006' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e006' AS UUID) AND activity_slug = 'football');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e006' AS UUID), 'table-tennis', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e006' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e006' AS UUID) AND activity_slug = 'table-tennis');
INSERT INTO users (id, email, email_normalized, password_hash, email_verified, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e007' AS UUID), 'marko_sk@dev.ekipa.test', 'marko_sk@dev.ekipa.test', '$2a$12$BeVRlIAi1jnV3ZirADgvEOURqSikHoB.4w22E1n3L3c4LT/Zm/s5y', TRUE, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e007' AS UUID) OR email_normalized = 'marko_sk@dev.ekipa.test');
INSERT INTO player_profiles
    (user_id, username, username_normalized, display_name, city, bio, locale, visibility, created_at, updated_at)
SELECT CAST('00000000-0000-4000-8000-00000000e007' AS UUID), 'marko_sk', 'marko_sk', 'Марко Стојановски', 'Skopje', 'Мал фудбал секоја недела.', 'mk', 'PUBLIC', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e007' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_profiles WHERE user_id = CAST('00000000-0000-4000-8000-00000000e007' AS UUID) OR username_normalized = 'marko_sk');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e007' AS UUID), 'football', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e007' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e007' AS UUID) AND activity_slug = 'football');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e007' AS UUID), 'basketball', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e007' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e007' AS UUID) AND activity_slug = 'basketball');
INSERT INTO users (id, email, email_normalized, password_hash, email_verified, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e008' AS UUID), 'ana_sk@dev.ekipa.test', 'ana_sk@dev.ekipa.test', '$2a$12$BeVRlIAi1jnV3ZirADgvEOURqSikHoB.4w22E1n3L3c4LT/Zm/s5y', TRUE, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e008' AS UUID) OR email_normalized = 'ana_sk@dev.ekipa.test');
INSERT INTO player_profiles
    (user_id, username, username_normalized, display_name, city, bio, locale, visibility, created_at, updated_at)
SELECT CAST('00000000-0000-4000-8000-00000000e008' AS UUID), 'ana_sk', 'ana_sk', 'Ана Петровска', 'Skopje', 'Одбојка и тенис, рекреативно.', 'mk', 'PUBLIC', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e008' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_profiles WHERE user_id = CAST('00000000-0000-4000-8000-00000000e008' AS UUID) OR username_normalized = 'ana_sk');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e008' AS UUID), 'volleyball', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e008' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e008' AS UUID) AND activity_slug = 'volleyball');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e008' AS UUID), 'tennis', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e008' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e008' AS UUID) AND activity_slug = 'tennis');
INSERT INTO users (id, email, email_normalized, password_hash, email_verified, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e009' AS UUID), 'besnik_sk@dev.ekipa.test', 'besnik_sk@dev.ekipa.test', '$2a$12$BeVRlIAi1jnV3ZirADgvEOURqSikHoB.4w22E1n3L3c4LT/Zm/s5y', TRUE, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e009' AS UUID) OR email_normalized = 'besnik_sk@dev.ekipa.test');
INSERT INTO player_profiles
    (user_id, username, username_normalized, display_name, city, bio, locale, visibility, created_at, updated_at)
SELECT CAST('00000000-0000-4000-8000-00000000e009' AS UUID), 'besnik_sk', 'besnik_sk', 'Besnik Ademi', 'Skopje', 'Futboll i vogël dhe CS2.', 'sq', 'PUBLIC', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e009' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_profiles WHERE user_id = CAST('00000000-0000-4000-8000-00000000e009' AS UUID) OR username_normalized = 'besnik_sk');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e009' AS UUID), 'football', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e009' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e009' AS UUID) AND activity_slug = 'football');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e009' AS UUID), 'counter-strike-2', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e009' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e009' AS UUID) AND activity_slug = 'counter-strike-2');

-- Keep the seed accounts usable: verified, not deleted, with the documented dev password.
UPDATE users
SET email_verified = TRUE, password_hash = '$2a$12$BeVRlIAi1jnV3ZirADgvEOURqSikHoB.4w22E1n3L3c4LT/Zm/s5y', deleted_at = NULL,
    verification_code_hash = NULL, verification_expires_at = NULL, verification_attempts = 0
WHERE id IN (
    CAST('00000000-0000-4000-8000-00000000e001' AS UUID),
    CAST('00000000-0000-4000-8000-00000000e002' AS UUID),
    CAST('00000000-0000-4000-8000-00000000e003' AS UUID),
    CAST('00000000-0000-4000-8000-00000000e004' AS UUID),
    CAST('00000000-0000-4000-8000-00000000e005' AS UUID),
    CAST('00000000-0000-4000-8000-00000000e006' AS UUID),
    CAST('00000000-0000-4000-8000-00000000e007' AS UUID),
    CAST('00000000-0000-4000-8000-00000000e008' AS UUID),
    CAST('00000000-0000-4000-8000-00000000e009' AS UUID));

-- 2. Open "looking to play" posts: expired seed posts are replaced, open ones are kept.
DELETE FROM availability_posts WHERE id IN (
    CAST('00000000-0000-4000-8000-00000000f001' AS UUID),
    CAST('00000000-0000-4000-8000-00000000f002' AS UUID),
    CAST('00000000-0000-4000-8000-00000000f003' AS UUID),
    CAST('00000000-0000-4000-8000-00000000f004' AS UUID),
    CAST('00000000-0000-4000-8000-00000000f005' AS UUID),
    CAST('00000000-0000-4000-8000-00000000f006' AS UUID))
  AND (status <> 'OPEN' OR expires_at <= CURRENT_TIMESTAMP + INTERVAL '1' HOUR);
INSERT INTO availability_posts
    (id, user_id, activity_slug, mode, message, visibility, status, expires_at, available_from, available_until,
     created_at, updated_at)
SELECT CAST('00000000-0000-4000-8000-00000000f001' AS UUID), CAST('00000000-0000-4000-8000-00000000e001' AS UUID), 'football', 'INDIVIDUAL_LTP', 'Kërkoj lojë futbolli sonte në Tiranë.', 'PUBLIC', 'OPEN', CURRENT_TIMESTAMP + INTERVAL '20' HOUR,
       CURRENT_TIMESTAMP + INTERVAL '1' HOUR, CURRENT_TIMESTAMP + INTERVAL '4' HOUR, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e001' AS UUID) AND activity_slug = 'football')
  AND NOT EXISTS (SELECT 1 FROM availability_posts WHERE id = CAST('00000000-0000-4000-8000-00000000f001' AS UUID));
INSERT INTO availability_posts
    (id, user_id, activity_slug, mode, message, visibility, status, expires_at, available_from, available_until,
     created_at, updated_at)
SELECT CAST('00000000-0000-4000-8000-00000000f002' AS UUID), CAST('00000000-0000-4000-8000-00000000e003' AS UUID), 'padel', 'PLAYER_LFG', 'Looking for a padel partner this week.', 'PUBLIC', 'OPEN', CURRENT_TIMESTAMP + INTERVAL '48' HOUR,
       CAST(NULL AS TIMESTAMP WITH TIME ZONE), CAST(NULL AS TIMESTAMP WITH TIME ZONE), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e003' AS UUID) AND activity_slug = 'padel')
  AND NOT EXISTS (SELECT 1 FROM availability_posts WHERE id = CAST('00000000-0000-4000-8000-00000000f002' AS UUID));
INSERT INTO availability_posts
    (id, user_id, activity_slug, mode, message, visibility, status, expires_at, available_from, available_until,
     created_at, updated_at)
SELECT CAST('00000000-0000-4000-8000-00000000f003' AS UUID), CAST('00000000-0000-4000-8000-00000000e004' AS UUID), 'counter-strike-2', 'PLAYER_LFG', 'Kërkoj 2 lojtarë për CS2 sonte.', 'PUBLIC', 'OPEN', CURRENT_TIMESTAMP + INTERVAL '12' HOUR,
       CAST(NULL AS TIMESTAMP WITH TIME ZONE), CAST(NULL AS TIMESTAMP WITH TIME ZONE), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e004' AS UUID) AND activity_slug = 'counter-strike-2')
  AND NOT EXISTS (SELECT 1 FROM availability_posts WHERE id = CAST('00000000-0000-4000-8000-00000000f003' AS UUID));
INSERT INTO availability_posts
    (id, user_id, activity_slug, mode, message, visibility, status, expires_at, available_from, available_until,
     created_at, updated_at)
SELECT CAST('00000000-0000-4000-8000-00000000f004' AS UUID), CAST('00000000-0000-4000-8000-00000000e005' AS UUID), 'basketball', 'INDIVIDUAL_LTP', 'Up for 3v3 streetball tomorrow.', 'PUBLIC', 'OPEN', CURRENT_TIMESTAMP + INTERVAL '36' HOUR,
       CURRENT_TIMESTAMP + INTERVAL '24' HOUR, CURRENT_TIMESTAMP + INTERVAL '27' HOUR, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e005' AS UUID) AND activity_slug = 'basketball')
  AND NOT EXISTS (SELECT 1 FROM availability_posts WHERE id = CAST('00000000-0000-4000-8000-00000000f004' AS UUID));
INSERT INTO availability_posts
    (id, user_id, activity_slug, mode, message, visibility, status, expires_at, available_from, available_until,
     created_at, updated_at)
SELECT CAST('00000000-0000-4000-8000-00000000f005' AS UUID), CAST('00000000-0000-4000-8000-00000000e007' AS UUID), 'football', 'INDIVIDUAL_LTP', 'Барам екипа за мал фудбал вечерва.', 'PUBLIC', 'OPEN', CURRENT_TIMESTAMP + INTERVAL '20' HOUR,
       CURRENT_TIMESTAMP + INTERVAL '2' HOUR, CURRENT_TIMESTAMP + INTERVAL '5' HOUR, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e007' AS UUID) AND activity_slug = 'football')
  AND NOT EXISTS (SELECT 1 FROM availability_posts WHERE id = CAST('00000000-0000-4000-8000-00000000f005' AS UUID));
INSERT INTO availability_posts
    (id, user_id, activity_slug, mode, message, visibility, status, expires_at, available_from, available_until,
     created_at, updated_at)
SELECT CAST('00000000-0000-4000-8000-00000000f006' AS UUID), CAST('00000000-0000-4000-8000-00000000e008' AS UUID), 'volleyball', 'PLAYER_LFG', 'Барам играчи за одбојка викендов.', 'PUBLIC', 'OPEN', CURRENT_TIMESTAMP + INTERVAL '60' HOUR,
       CAST(NULL AS TIMESTAMP WITH TIME ZONE), CAST(NULL AS TIMESTAMP WITH TIME ZONE), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e008' AS UUID) AND activity_slug = 'volleyball')
  AND NOT EXISTS (SELECT 1 FROM availability_posts WHERE id = CAST('00000000-0000-4000-8000-00000000f006' AS UUID));

-- 3. Open matches today and tomorrow: seed matches that started (or start within 15 minutes) are replaced, so the
--    lists are never empty; upcoming ones are kept with the players who joined them.
DELETE FROM matches WHERE id IN (
    CAST('00000000-0000-4000-8000-00000000a001' AS UUID),
    CAST('00000000-0000-4000-8000-00000000a002' AS UUID),
    CAST('00000000-0000-4000-8000-00000000a003' AS UUID),
    CAST('00000000-0000-4000-8000-00000000a004' AS UUID),
    CAST('00000000-0000-4000-8000-00000000a005' AS UUID),
    CAST('00000000-0000-4000-8000-00000000a006' AS UUID),
    CAST('00000000-0000-4000-8000-00000000a007' AS UUID),
    CAST('00000000-0000-4000-8000-00000000a008' AS UUID))
  AND start_at <= CURRENT_TIMESTAMP + INTERVAL '15' MINUTE;
INSERT INTO matches
    (id, owner_id, activity_slug, title, description, start_at, end_at, max_players, status, created_at, updated_at,
     city, place, venue_id, format)
SELECT CAST('00000000-0000-4000-8000-00000000a001' AS UUID), CAST('00000000-0000-4000-8000-00000000e001' AS UUID), 'football', 'Futboll 5v5 në Kombinat', CAST(NULL AS VARCHAR(500)), CURRENT_TIMESTAMP + INTERVAL '2' HOUR, CURRENT_TIMESTAMP + INTERVAL '2' HOUR + INTERVAL '90' MINUTE, 10, 'OPEN',
       CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'Tirana', 'Fusha sintetike Kombinat', CAST(NULL AS UUID), '5v5'
WHERE EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e001' AS UUID) AND activity_slug = 'football')
  AND TRUE
  AND NOT EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a001' AS UUID));
INSERT INTO match_participants (match_id, user_id, joined_at)
SELECT CAST('00000000-0000-4000-8000-00000000a001' AS UUID), CAST('00000000-0000-4000-8000-00000000e001' AS UUID), CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a001' AS UUID))
  AND EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e001' AS UUID) AND activity_slug = 'football')
  AND NOT EXISTS (SELECT 1 FROM match_participants WHERE match_id = CAST('00000000-0000-4000-8000-00000000a001' AS UUID) AND user_id = CAST('00000000-0000-4000-8000-00000000e001' AS UUID));
INSERT INTO match_participants (match_id, user_id, joined_at)
SELECT CAST('00000000-0000-4000-8000-00000000a001' AS UUID), CAST('00000000-0000-4000-8000-00000000e003' AS UUID), CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a001' AS UUID))
  AND EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e003' AS UUID) AND activity_slug = 'football')
  AND NOT EXISTS (SELECT 1 FROM match_participants WHERE match_id = CAST('00000000-0000-4000-8000-00000000a001' AS UUID) AND user_id = CAST('00000000-0000-4000-8000-00000000e003' AS UUID));
INSERT INTO matches
    (id, owner_id, activity_slug, title, description, start_at, end_at, max_players, status, created_at, updated_at,
     city, place, venue_id, format)
SELECT CAST('00000000-0000-4000-8000-00000000a002' AS UUID), CAST('00000000-0000-4000-8000-00000000e002' AS UUID), 'volleyball', 'Volejboll te Parku i Liqenit', CAST(NULL AS VARCHAR(500)), CURRENT_TIMESTAMP + INTERVAL '4' HOUR, CURRENT_TIMESTAMP + INTERVAL '4' HOUR + INTERVAL '90' MINUTE, 12, 'OPEN',
       CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'Tirana', 'Fusha e volejbollit, Parku i Liqenit', CAST(NULL AS UUID), '6v6'
WHERE EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e002' AS UUID) AND activity_slug = 'volleyball')
  AND TRUE
  AND NOT EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a002' AS UUID));
INSERT INTO match_participants (match_id, user_id, joined_at)
SELECT CAST('00000000-0000-4000-8000-00000000a002' AS UUID), CAST('00000000-0000-4000-8000-00000000e002' AS UUID), CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a002' AS UUID))
  AND EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e002' AS UUID) AND activity_slug = 'volleyball')
  AND NOT EXISTS (SELECT 1 FROM match_participants WHERE match_id = CAST('00000000-0000-4000-8000-00000000a002' AS UUID) AND user_id = CAST('00000000-0000-4000-8000-00000000e002' AS UUID));
INSERT INTO matches
    (id, owner_id, activity_slug, title, description, start_at, end_at, max_players, status, created_at, updated_at,
     city, place, venue_id, format)
SELECT CAST('00000000-0000-4000-8000-00000000a003' AS UUID), CAST('00000000-0000-4000-8000-00000000e003' AS UUID), 'padel', 'Padel doubles', CAST(NULL AS VARCHAR(500)), CURRENT_TIMESTAMP + INTERVAL '26' HOUR, CURRENT_TIMESTAMP + INTERVAL '26' HOUR + INTERVAL '90' MINUTE, 4, 'OPEN',
       CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'Tirana', 'Padel Club Tirana', CAST(NULL AS UUID), '2v2'
WHERE EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e003' AS UUID) AND activity_slug = 'padel')
  AND TRUE
  AND NOT EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a003' AS UUID));
INSERT INTO match_participants (match_id, user_id, joined_at)
SELECT CAST('00000000-0000-4000-8000-00000000a003' AS UUID), CAST('00000000-0000-4000-8000-00000000e003' AS UUID), CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a003' AS UUID))
  AND EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e003' AS UUID) AND activity_slug = 'padel')
  AND NOT EXISTS (SELECT 1 FROM match_participants WHERE match_id = CAST('00000000-0000-4000-8000-00000000a003' AS UUID) AND user_id = CAST('00000000-0000-4000-8000-00000000e003' AS UUID));
INSERT INTO matches
    (id, owner_id, activity_slug, title, description, start_at, end_at, max_players, status, created_at, updated_at,
     city, place, venue_id, format)
SELECT CAST('00000000-0000-4000-8000-00000000a004' AS UUID), CAST('00000000-0000-4000-8000-00000000e004' AS UUID), 'football', 'Futboll 6v6 te Pallati i Rinisë', CAST(NULL AS VARCHAR(500)), CURRENT_TIMESTAMP + INTERVAL '3' HOUR, CURRENT_TIMESTAMP + INTERVAL '3' HOUR + INTERVAL '90' MINUTE, 12, 'OPEN',
       CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'Prishtina', 'Fusha te Pallati i Rinisë', CAST(NULL AS UUID), '6v6'
WHERE EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e004' AS UUID) AND activity_slug = 'football')
  AND TRUE
  AND NOT EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a004' AS UUID));
INSERT INTO match_participants (match_id, user_id, joined_at)
SELECT CAST('00000000-0000-4000-8000-00000000a004' AS UUID), CAST('00000000-0000-4000-8000-00000000e004' AS UUID), CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a004' AS UUID))
  AND EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e004' AS UUID) AND activity_slug = 'football')
  AND NOT EXISTS (SELECT 1 FROM match_participants WHERE match_id = CAST('00000000-0000-4000-8000-00000000a004' AS UUID) AND user_id = CAST('00000000-0000-4000-8000-00000000e004' AS UUID));
INSERT INTO match_participants (match_id, user_id, joined_at)
SELECT CAST('00000000-0000-4000-8000-00000000a004' AS UUID), CAST('00000000-0000-4000-8000-00000000e006' AS UUID), CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a004' AS UUID))
  AND EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e006' AS UUID) AND activity_slug = 'football')
  AND NOT EXISTS (SELECT 1 FROM match_participants WHERE match_id = CAST('00000000-0000-4000-8000-00000000a004' AS UUID) AND user_id = CAST('00000000-0000-4000-8000-00000000e006' AS UUID));
INSERT INTO matches
    (id, owner_id, activity_slug, title, description, start_at, end_at, max_players, status, created_at, updated_at,
     city, place, venue_id, format)
SELECT CAST('00000000-0000-4000-8000-00000000a005' AS UUID), CAST('00000000-0000-4000-8000-00000000e005' AS UUID), 'basketball', '3v3 streetball Germia', CAST(NULL AS VARCHAR(500)), CURRENT_TIMESTAMP + INTERVAL '27' HOUR, CURRENT_TIMESTAMP + INTERVAL '27' HOUR + INTERVAL '90' MINUTE, 6, 'OPEN',
       CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'Prishtina', 'Fusha e basketbollit, Germia', CAST(NULL AS UUID), '3v3'
WHERE EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e005' AS UUID) AND activity_slug = 'basketball')
  AND TRUE
  AND NOT EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a005' AS UUID));
INSERT INTO match_participants (match_id, user_id, joined_at)
SELECT CAST('00000000-0000-4000-8000-00000000a005' AS UUID), CAST('00000000-0000-4000-8000-00000000e005' AS UUID), CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a005' AS UUID))
  AND EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e005' AS UUID) AND activity_slug = 'basketball')
  AND NOT EXISTS (SELECT 1 FROM match_participants WHERE match_id = CAST('00000000-0000-4000-8000-00000000a005' AS UUID) AND user_id = CAST('00000000-0000-4000-8000-00000000e005' AS UUID));
INSERT INTO matches
    (id, owner_id, activity_slug, title, description, start_at, end_at, max_players, status, created_at, updated_at,
     city, place, venue_id, format)
SELECT CAST('00000000-0000-4000-8000-00000000a006' AS UUID), CAST('00000000-0000-4000-8000-00000000e006' AS UUID), 'table-tennis', 'Pingpong 1v1', CAST(NULL AS VARCHAR(500)), CURRENT_TIMESTAMP + INTERVAL '28' HOUR, CURRENT_TIMESTAMP + INTERVAL '28' HOUR + INTERVAL '90' MINUTE, 2, 'OPEN',
       CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'Prishtina', 'Klubi i pingpongut Dardania', CAST(NULL AS UUID), '1v1'
WHERE EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e006' AS UUID) AND activity_slug = 'table-tennis')
  AND TRUE
  AND NOT EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a006' AS UUID));
INSERT INTO match_participants (match_id, user_id, joined_at)
SELECT CAST('00000000-0000-4000-8000-00000000a006' AS UUID), CAST('00000000-0000-4000-8000-00000000e006' AS UUID), CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a006' AS UUID))
  AND EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e006' AS UUID) AND activity_slug = 'table-tennis')
  AND NOT EXISTS (SELECT 1 FROM match_participants WHERE match_id = CAST('00000000-0000-4000-8000-00000000a006' AS UUID) AND user_id = CAST('00000000-0000-4000-8000-00000000e006' AS UUID));
INSERT INTO matches
    (id, owner_id, activity_slug, title, description, start_at, end_at, max_players, status, created_at, updated_at,
     city, place, venue_id, format)
SELECT CAST('00000000-0000-4000-8000-00000000a007' AS UUID), CAST('00000000-0000-4000-8000-00000000e007' AS UUID), 'football', 'Мал фудбал во Карпош', CAST(NULL AS VARCHAR(500)), CURRENT_TIMESTAMP + INTERVAL '5' HOUR, CURRENT_TIMESTAMP + INTERVAL '5' HOUR + INTERVAL '90' MINUTE, 10, 'OPEN',
       CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'Skopje', 'Dev Arena Karposh', CAST('00000000-0000-4000-8000-00000000d001' AS UUID), '5v5'
WHERE EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e007' AS UUID) AND activity_slug = 'football')
  AND EXISTS (SELECT 1 FROM venues WHERE id = CAST('00000000-0000-4000-8000-00000000d001' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a007' AS UUID));
INSERT INTO match_participants (match_id, user_id, joined_at)
SELECT CAST('00000000-0000-4000-8000-00000000a007' AS UUID), CAST('00000000-0000-4000-8000-00000000e007' AS UUID), CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a007' AS UUID))
  AND EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e007' AS UUID) AND activity_slug = 'football')
  AND NOT EXISTS (SELECT 1 FROM match_participants WHERE match_id = CAST('00000000-0000-4000-8000-00000000a007' AS UUID) AND user_id = CAST('00000000-0000-4000-8000-00000000e007' AS UUID));
INSERT INTO match_participants (match_id, user_id, joined_at)
SELECT CAST('00000000-0000-4000-8000-00000000a007' AS UUID), CAST('00000000-0000-4000-8000-00000000e009' AS UUID), CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a007' AS UUID))
  AND EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e009' AS UUID) AND activity_slug = 'football')
  AND NOT EXISTS (SELECT 1 FROM match_participants WHERE match_id = CAST('00000000-0000-4000-8000-00000000a007' AS UUID) AND user_id = CAST('00000000-0000-4000-8000-00000000e009' AS UUID));
INSERT INTO matches
    (id, owner_id, activity_slug, title, description, start_at, end_at, max_players, status, created_at, updated_at,
     city, place, venue_id, format)
SELECT CAST('00000000-0000-4000-8000-00000000a008' AS UUID), CAST('00000000-0000-4000-8000-00000000e008' AS UUID), 'volleyball', 'Одбојка во Центар', CAST(NULL AS VARCHAR(500)), CURRENT_TIMESTAMP + INTERVAL '25' HOUR, CURRENT_TIMESTAMP + INTERVAL '25' HOUR + INTERVAL '90' MINUTE, 12, 'OPEN',
       CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'Skopje', 'Dev Sports Hall Center', CAST('00000000-0000-4000-8000-00000000d002' AS UUID), '6v6'
WHERE EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e008' AS UUID) AND activity_slug = 'volleyball')
  AND EXISTS (SELECT 1 FROM venues WHERE id = CAST('00000000-0000-4000-8000-00000000d002' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a008' AS UUID));
INSERT INTO match_participants (match_id, user_id, joined_at)
SELECT CAST('00000000-0000-4000-8000-00000000a008' AS UUID), CAST('00000000-0000-4000-8000-00000000e008' AS UUID), CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM matches WHERE id = CAST('00000000-0000-4000-8000-00000000a008' AS UUID))
  AND EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e008' AS UUID) AND activity_slug = 'volleyball')
  AND NOT EXISTS (SELECT 1 FROM match_participants WHERE match_id = CAST('00000000-0000-4000-8000-00000000a008' AS UUID) AND user_id = CAST('00000000-0000-4000-8000-00000000e008' AS UUID));

-- 4. One development super admin, so the admin site and the team-creator licence flow can be tried on a fresh dev
--    database (the role has no application endpoint; see docs/runbooks/super-admin-bootstrap.md for production).
INSERT INTO users (id, email, email_normalized, password_hash, email_verified, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e0a1' AS UUID), 'admin_dev@dev.ekipa.test', 'admin_dev@dev.ekipa.test', '$2a$12$BeVRlIAi1jnV3ZirADgvEOURqSikHoB.4w22E1n3L3c4LT/Zm/s5y', TRUE, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e0a1' AS UUID) OR email_normalized = 'admin_dev@dev.ekipa.test');
INSERT INTO player_profiles
    (user_id, username, username_normalized, display_name, city, bio, locale, visibility, created_at, updated_at)
SELECT CAST('00000000-0000-4000-8000-00000000e0a1' AS UUID), 'admin_dev', 'admin_dev', 'Dev Admin', 'Tirana', 'Development staff account.', 'en', 'PUBLIC', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e0a1' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_profiles WHERE user_id = CAST('00000000-0000-4000-8000-00000000e0a1' AS UUID) OR username_normalized = 'admin_dev');
INSERT INTO player_activities (user_id, activity_slug, created_at)
SELECT CAST('00000000-0000-4000-8000-00000000e0a1' AS UUID), 'football', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e0a1' AS UUID))
  AND NOT EXISTS (SELECT 1 FROM player_activities WHERE user_id = CAST('00000000-0000-4000-8000-00000000e0a1' AS UUID) AND activity_slug = 'football');
INSERT INTO user_roles (user_id, role_code, granted_at, granted_by)
SELECT CAST('00000000-0000-4000-8000-00000000e0a1' AS UUID), 'SUPER_ADMIN', CURRENT_TIMESTAMP, NULL
WHERE EXISTS (SELECT 1 FROM users WHERE id = CAST('00000000-0000-4000-8000-00000000e0a1' AS UUID) AND email_verified = TRUE)
  AND NOT EXISTS (SELECT 1 FROM user_roles WHERE user_id = CAST('00000000-0000-4000-8000-00000000e0a1' AS UUID) AND role_code = 'SUPER_ADMIN');
