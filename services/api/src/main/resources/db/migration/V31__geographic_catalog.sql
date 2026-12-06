-- T11 geographic catalog: countries and cities with stable ids and names in sq, mk and en.
-- Match, venue and availability rows keep their free-text `city`, which stays the canonical English city name,
-- so every existing filter keeps working. Profiles gain exact ids (country_code, city_id) and an optional display flag.
-- Legacy profile cities (Tirana, Prishtina, Skopje in any language or spelling) are matched to ids below; text that
-- matches nothing stays as a custom locality with no city id. The city text itself is never changed, nothing is deleted.

CREATE TABLE countries (
    code VARCHAR(2) PRIMARY KEY,
    name_en VARCHAR(80) NOT NULL,
    name_sq VARCHAR(80) NOT NULL,
    name_mk VARCHAR(80) NOT NULL,
    launch BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE cities (
    id VARCHAR(40) PRIMARY KEY,
    country_code VARCHAR(2) NOT NULL REFERENCES countries(code),
    name_en VARCHAR(80) NOT NULL UNIQUE,
    name_sq VARCHAR(80) NOT NULL,
    name_mk VARCHAR(80) NOT NULL,
    aliases VARCHAR(300) NOT NULL DEFAULT ''
);
CREATE INDEX cities_country_idx ON cities(country_code);

INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('AL', 'Albania', 'Shqipëri', 'Албанија', TRUE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('XK', 'Kosovo', 'Kosovë', 'Косово', TRUE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('MK', 'North Macedonia', 'Maqedonia e Veriut', 'Северна Македонија', TRUE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('ME', 'Montenegro', 'Mali i Zi', 'Црна Гора', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('RS', 'Serbia', 'Serbi', 'Србија', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('GR', 'Greece', 'Greqi', 'Грција', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('BG', 'Bulgaria', 'Bullgari', 'Бугарија', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('TR', 'Turkey', 'Turqi', 'Турција', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('HR', 'Croatia', 'Kroaci', 'Хрватска', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('SI', 'Slovenia', 'Slloveni', 'Словенија', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('BA', 'Bosnia and Herzegovina', 'Bosnjë dhe Hercegovinë', 'Босна и Херцеговина', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('IT', 'Italy', 'Itali', 'Италија', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('DE', 'Germany', 'Gjermani', 'Германија', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('CH', 'Switzerland', 'Zvicër', 'Швајцарија', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('AT', 'Austria', 'Austri', 'Австрија', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('FR', 'France', 'Francë', 'Франција', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('GB', 'United Kingdom', 'Mbretëria e Bashkuar', 'Обединето Кралство', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('US', 'United States', 'Shtetet e Bashkuara', 'Соединети Американски Држави', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('SE', 'Sweden', 'Suedi', 'Шведска', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('BE', 'Belgium', 'Belgjikë', 'Белгија', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('NL', 'Netherlands', 'Holandë', 'Холандија', FALSE);
INSERT INTO countries (code, name_en, name_sq, name_mk, launch) VALUES ('CA', 'Canada', 'Kanada', 'Канада', FALSE);

INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('tirana', 'AL', 'Tirana', 'Tiranë', 'Тирана', 'tirane|tiranë');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('durres', 'AL', 'Durrës', 'Durrës', 'Драч', 'durres|durrës|durazzo');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('vlore', 'AL', 'Vlorë', 'Vlorë', 'Валона', 'vlore|vlorë|vlora');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('shkoder', 'AL', 'Shkodër', 'Shkodër', 'Скадар', 'shkoder|shkodër|scutari');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('elbasan', 'AL', 'Elbasan', 'Elbasan', 'Елбасан', 'elbasani');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('korce', 'AL', 'Korçë', 'Korçë', 'Корча', 'korce|korçë|korca');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('fier', 'AL', 'Fier', 'Fier', 'Фиер', 'fieri');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('berat', 'AL', 'Berat', 'Berat', 'Берат', 'berati');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('lushnje', 'AL', 'Lushnjë', 'Lushnjë', 'Лушња', 'lushnje|lushnjë');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('pogradec', 'AL', 'Pogradec', 'Pogradec', 'Поградец', 'pogradeci');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('gjirokaster', 'AL', 'Gjirokastër', 'Gjirokastër', 'Ѓирокастра', 'gjirokaster|gjirokastër');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('prishtina', 'XK', 'Prishtina', 'Prishtinë', 'Приштина', 'prishtine|prishtinë|pristina|priština');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('prizren', 'XK', 'Prizren', 'Prizren', 'Призрен', 'prizreni');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('ferizaj', 'XK', 'Ferizaj', 'Ferizaj', 'Урошевац', 'urosevac|uroševac');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('peje', 'XK', 'Pejë', 'Pejë', 'Пеќ', 'peje|pejë|peć|pec|peja');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('gjakove', 'XK', 'Gjakovë', 'Gjakovë', 'Ѓаковица', 'gjakove|gjakovë|djakovica|đakovica');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('mitrovice', 'XK', 'Mitrovicë', 'Mitrovicë', 'Митровица', 'mitrovice|mitrovicë|mitrovica');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('gjilan', 'XK', 'Gjilan', 'Gjilan', 'Гњилане', 'gnjilane|gjilani');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('podujeve', 'XK', 'Podujevë', 'Podujevë', 'Подујево', 'podujeve|podujevë|podujevo');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('vushtrri', 'XK', 'Vushtrri', 'Vushtrri', 'Вучитрн', 'vucitrn|vushtrria');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('suhareke', 'XK', 'Suharekë', 'Suharekë', 'Сува Река', 'suhareke|suharekë|suva reka');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('lipjan', 'XK', 'Lipjan', 'Lipjan', 'Липљан', 'lipljan');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('skopje', 'MK', 'Skopje', 'Shkup', 'Скопје', 'shkup|shkupi|skopje');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('tetovo', 'MK', 'Tetovo', 'Tetovë', 'Тетово', 'tetove|tetovë');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('bitola', 'MK', 'Bitola', 'Manastir', 'Битола', 'manastir|monastir');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('ohrid', 'MK', 'Ohrid', 'Ohër', 'Охрид', 'oher|ohër');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('kumanovo', 'MK', 'Kumanovo', 'Kumanovë', 'Куманово', 'kumanove|kumanovë');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('prilep', 'MK', 'Prilep', 'Prilep', 'Прилеп', 'prilepi');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('veles', 'MK', 'Veles', 'Veles', 'Велес', 'velesi');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('stip', 'MK', 'Štip', 'Shtip', 'Штип', 'stip|shtip|štip');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('gostivar', 'MK', 'Gostivar', 'Gostivar', 'Гостивар', '');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('strumica', 'MK', 'Strumica', 'Strumicë', 'Струмица', 'strumice|strumicë');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('struga', 'MK', 'Struga', 'Strugë', 'Струга', 'struge|strugë');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('kicevo', 'MK', 'Kičevo', 'Kërçovë', 'Кичево', 'kicevo|kičevo|kercove|kërçovë');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('gevgelija', 'MK', 'Gevgelija', 'Gjevgjeli', 'Гевгелија', 'gjevgjeli');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('debar', 'MK', 'Debar', 'Dibër', 'Дебар', 'diber|dibër');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('podgorica', 'ME', 'Podgorica', 'Podgoricë', 'Подгорица', 'podgorice|podgoricë');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('belgrade', 'RS', 'Belgrade', 'Beograd', 'Белград', 'beograd|beogradi');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('thessaloniki', 'GR', 'Thessaloniki', 'Selanik', 'Солун', 'salonika|solun|selanik');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('athens', 'GR', 'Athens', 'Athinë', 'Атина', 'athine|athinë|athina');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('sofia', 'BG', 'Sofia', 'Sofje', 'Софија', 'sofje');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('istanbul', 'TR', 'Istanbul', 'Stamboll', 'Истанбул', 'stamboll');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('zagreb', 'HR', 'Zagreb', 'Zagreb', 'Загреб', '');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('ljubljana', 'SI', 'Ljubljana', 'Lubjanë', 'Љубљана', 'lubjane|lubjanë');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('sarajevo', 'BA', 'Sarajevo', 'Sarajevë', 'Сараево', 'sarajeve|sarajevë');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('milan', 'IT', 'Milan', 'Milano', 'Милано', 'milano');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('rome', 'IT', 'Rome', 'Romë', 'Рим', 'roma|rome|romë');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('berlin', 'DE', 'Berlin', 'Berlin', 'Берлин', '');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('munich', 'DE', 'Munich', 'Mynih', 'Минхен', 'munchen|münchen|mynih');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('zurich', 'CH', 'Zurich', 'Cyrih', 'Цирих', 'zürich|zuerich|cyrih');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('bern', 'CH', 'Bern', 'Bernë', 'Берн', 'berne|bernë');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('vienna', 'AT', 'Vienna', 'Vjenë', 'Виена', 'wien|vjene|vjenë');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('paris', 'FR', 'Paris', 'Paris', 'Париз', '');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('london', 'GB', 'London', 'Londër', 'Лондон', 'londer|londër');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('new-york', 'US', 'New York', 'Nju Jork', 'Њујорк', 'nyc|new york|nju jork');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('stockholm', 'SE', 'Stockholm', 'Stokholm', 'Стокхолм', 'stokholm');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('brussels', 'BE', 'Brussels', 'Bruksel', 'Брисел', 'bruksel|bruxelles');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('amsterdam', 'NL', 'Amsterdam', 'Amsterdam', 'Амстердам', '');
INSERT INTO cities (id, country_code, name_en, name_sq, name_mk, aliases) VALUES ('toronto', 'CA', 'Toronto', 'Toronto', 'Торонто', '');

ALTER TABLE player_profiles ADD COLUMN country_code VARCHAR(2) REFERENCES countries(code);
ALTER TABLE player_profiles ADD COLUMN city_id VARCHAR(40) REFERENCES cities(id);
-- The flag shown beside a name is a choice, not proof of residence or nationality.
ALTER TABLE player_profiles ADD COLUMN show_flag BOOLEAN NOT NULL DEFAULT FALSE;

-- Legacy city text to ids: exact (case-insensitive) match on any of the three names or on an alias.
UPDATE player_profiles SET city_id = (
    SELECT MIN(c.id) FROM cities c
    WHERE LOWER(TRIM(player_profiles.city)) IN (LOWER(c.name_en), LOWER(c.name_sq), LOWER(c.name_mk))
       OR POSITION('|' || LOWER(TRIM(player_profiles.city)) || '|' IN '|' || c.aliases || '|') > 0
) WHERE city IS NOT NULL;

UPDATE player_profiles SET country_code = (SELECT c.country_code FROM cities c WHERE c.id = player_profiles.city_id)
WHERE city_id IS NOT NULL;

CREATE INDEX player_profiles_city_id_idx ON player_profiles(city_id);
CREATE INDEX player_profiles_country_idx ON player_profiles(country_code);
