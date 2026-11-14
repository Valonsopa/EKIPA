CREATE TABLE activities (
    slug VARCHAR(80) PRIMARY KEY,
    icon_key VARCHAR(40) NOT NULL,
    pilot BOOLEAN NOT NULL DEFAULT FALSE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL
);

CREATE TABLE activity_translations (
    activity_slug VARCHAR(80) NOT NULL REFERENCES activities(slug),
    locale VARCHAR(2) NOT NULL,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(500) NOT NULL,
    PRIMARY KEY (activity_slug, locale)
);

CREATE TABLE activity_formats (
    activity_slug VARCHAR(80) NOT NULL REFERENCES activities(slug),
    code VARCHAR(40) NOT NULL,
    sort_order INTEGER NOT NULL,
    PRIMARY KEY (activity_slug, code)
);

CREATE TABLE format_translations (
    activity_slug VARCHAR(80) NOT NULL,
    format_code VARCHAR(40) NOT NULL,
    locale VARCHAR(2) NOT NULL,
    name VARCHAR(120) NOT NULL,
    PRIMARY KEY (activity_slug, format_code, locale),
    FOREIGN KEY (activity_slug, format_code)
        REFERENCES activity_formats(activity_slug, code)
);

INSERT INTO activities (slug, icon_key, pilot, sort_order) VALUES
    ('football', 'football', TRUE, 1),
    ('basketball', 'basketball', FALSE, 2),
    ('volleyball', 'volleyball', FALSE, 3),
    ('tennis', 'tennis', FALSE, 4),
    ('table-tennis', 'table-tennis', FALSE, 5),
    ('padel', 'padel', FALSE, 6),
    ('counter-strike-2', 'counter-strike', TRUE, 7);

INSERT INTO activity_translations (activity_slug, locale, name, description) VALUES
    ('football', 'sq', 'Futboll', 'Gjej lojtarë dhe ndeshje futbolli pranë teje.'),
    ('football', 'mk', 'Фудбал', 'Најди играчи и фудбалски натпревари во близина.'),
    ('football', 'en', 'Football', 'Find players and football matches near you.'),
    ('basketball', 'sq', 'Basketboll', 'Organizo ndeshje dhe ekipe basketbolli.'),
    ('basketball', 'mk', 'Кошарка', 'Организирај кошаркарски натпревари и тимови.'),
    ('basketball', 'en', 'Basketball', 'Organize basketball matches and teams.'),
    ('volleyball', 'sq', 'Volejboll', 'Gjej lojtarë dhe ekipe volejbolli.'),
    ('volleyball', 'mk', 'Одбојка', 'Најди играчи и одбојкарски тимови.'),
    ('volleyball', 'en', 'Volleyball', 'Find volleyball players and teams.'),
    ('tennis', 'sq', 'Tenis', 'Gjej kundërshtarë për teke dhe dyshe.'),
    ('tennis', 'mk', 'Тенис', 'Најди противници за сингл и двојки.'),
    ('tennis', 'en', 'Tennis', 'Find singles and doubles opponents.'),
    ('table-tennis', 'sq', 'Ping pong', 'Gjej kundërshtarë për ping pong.'),
    ('table-tennis', 'mk', 'Пинг-понг', 'Најди противници за пинг-понг.'),
    ('table-tennis', 'en', 'Table tennis', 'Find table tennis opponents.'),
    ('padel', 'sq', 'Padel', 'Gjej partnerë dhe kundërshtarë për padel.'),
    ('padel', 'mk', 'Падел', 'Најди партнери и противници за падел.'),
    ('padel', 'en', 'Padel', 'Find padel partners and opponents.'),
    ('counter-strike-2', 'sq', 'Counter-Strike 2', 'Gjej lojtarë dhe skuadra për CS2.'),
    ('counter-strike-2', 'mk', 'Counter-Strike 2', 'Најди играчи и тимови за CS2.'),
    ('counter-strike-2', 'en', 'Counter-Strike 2', 'Find CS2 players and teams.');

INSERT INTO activity_formats (activity_slug, code, sort_order) VALUES
    ('football', '5v5', 1), ('football', '6v6', 2), ('football', '7v7', 3), ('football', '11v11', 4),
    ('basketball', '3v3', 1), ('basketball', '5v5', 2),
    ('volleyball', '2v2', 1), ('volleyball', '6v6', 2),
    ('tennis', 'singles', 1), ('tennis', 'doubles', 2),
    ('table-tennis', 'singles', 1), ('table-tennis', 'doubles', 2),
    ('padel', 'doubles', 1),
    ('counter-strike-2', '5v5', 1);

INSERT INTO format_translations (activity_slug, format_code, locale, name)
SELECT activity_slug, code, 'sq', code FROM activity_formats;
INSERT INTO format_translations (activity_slug, format_code, locale, name)
SELECT activity_slug, code, 'mk', code FROM activity_formats;
INSERT INTO format_translations (activity_slug, format_code, locale, name)
SELECT activity_slug, code, 'en', code FROM activity_formats;
UPDATE format_translations SET name = 'Tek' WHERE format_code = 'singles' AND locale = 'sq';
UPDATE format_translations SET name = 'Поединечно' WHERE format_code = 'singles' AND locale = 'mk';
UPDATE format_translations SET name = 'Singles' WHERE format_code = 'singles' AND locale = 'en';
UPDATE format_translations SET name = 'Dyshe' WHERE format_code = 'doubles' AND locale = 'sq';
UPDATE format_translations SET name = 'Двојки' WHERE format_code = 'doubles' AND locale = 'mk';
UPDATE format_translations SET name = 'Doubles' WHERE format_code = 'doubles' AND locale = 'en';
