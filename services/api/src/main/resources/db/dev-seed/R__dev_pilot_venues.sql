-- Development-only pilot venues. Loaded only by the dev profile (application-dev.yml adds
-- classpath:db/dev-seed to spring.flyway.locations). Production never loads this folder.
-- Addresses are illustrative sample data for local testing, not a verified venue directory.
DELETE FROM venue_activities WHERE venue_id IN (
    '00000000-0000-4000-8000-00000000d001', '00000000-0000-4000-8000-00000000d002',
    '00000000-0000-4000-8000-00000000d003', '00000000-0000-4000-8000-00000000d004',
    '00000000-0000-4000-8000-00000000d005');
DELETE FROM venues WHERE id IN (
    '00000000-0000-4000-8000-00000000d001', '00000000-0000-4000-8000-00000000d002',
    '00000000-0000-4000-8000-00000000d003', '00000000-0000-4000-8000-00000000d004',
    '00000000-0000-4000-8000-00000000d005');

INSERT INTO venues (id, name, city, address, latitude, longitude) VALUES
    ('00000000-0000-4000-8000-00000000d001', 'Dev Arena Karposh', 'Skopje', 'Sample street 1, Karposh', 42.004100, 21.393400),
    ('00000000-0000-4000-8000-00000000d002', 'Dev Sports Hall Center', 'Skopje', 'Sample street 2, Centar', NULL, NULL),
    ('00000000-0000-4000-8000-00000000d003', 'Dev Futsal Tetovo', 'Tetovo', 'Sample street 3', NULL, NULL),
    ('00000000-0000-4000-8000-00000000d004', 'Dev Tennis Club Ohrid', 'Ohrid', 'Sample street 4', NULL, NULL),
    ('00000000-0000-4000-8000-00000000d005', 'Dev Gaming Lounge', 'Skopje', 'Sample street 5', NULL, NULL);

INSERT INTO venue_activities (venue_id, activity_slug) VALUES
    ('00000000-0000-4000-8000-00000000d001', 'football'),
    ('00000000-0000-4000-8000-00000000d002', 'basketball'),
    ('00000000-0000-4000-8000-00000000d002', 'volleyball'),
    ('00000000-0000-4000-8000-00000000d003', 'football'),
    ('00000000-0000-4000-8000-00000000d004', 'tennis'),
    ('00000000-0000-4000-8000-00000000d005', 'counter-strike-2');
