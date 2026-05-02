-- Enable unaccent for fuzzy matching
CREATE EXTENSION IF NOT EXISTS unaccent;

-- Seed top-100 popular countries
WITH ranked(code, rk) AS (VALUES
('FR', 1),('ES', 2),('US', 3),('CN', 4),('IT', 5),('TR', 6),('MX', 7),('DE', 8),('TH', 9),('GB', 10),
('AT', 11),('JP', 12),('GR', 13),('MY', 14),('PT', 15),('NL', 16),('HK', 17),('SA', 18),('HU', 19),('CA', 20),
('PL', 21),('CZ', 22),('RU', 23),('KR', 24),('EG', 25),('AE', 26),('MA', 27),('ID', 28),('IE', 29),('BE', 30),
('CH', 31),('SE', 32),('DK', 33),('NO', 34),('FI', 35),('AU', 36),('NZ', 37),('IL', 38),('SG', 39),('VN', 40),
('IN', 41),('AR', 42),('BR', 43),('CL', 44),('PE', 45),('ZA', 46),('KE', 47),('PH', 48),('HR', 49),('IS', 50),
('BG', 51),('RO', 52),('UA', 53),('RS', 54),('SK', 55),('SI', 56),('EE', 57),('LV', 58),('LT', 59),('CY', 60),
('MT', 61),('LU', 62),('MC', 63),('AD', 64),('SM', 65),('VA', 66),('LI', 67),('JO', 68),('LB', 69),('QA', 70),
('KW', 71),('BH', 72),('OM', 73),('IR', 74),('IQ', 75),('UZ', 76),('GE', 77),('AM', 78),('AZ', 79),('KZ', 80),
('KG', 81),('MN', 82),('TW', 83),('LK', 84),('NP', 85),('BD', 86),('PK', 87),('KH', 88),('LA', 89),('MM', 90),
('BN', 91),('MV', 92),('DO', 93),('CU', 94),('JM', 95),('BS', 96),('BB', 97),('CR', 98),('PA', 99),('GT', 100)
)
UPDATE public.geo_countries g
SET is_popular = true, popularity_rank = r.rk
FROM ranked r WHERE g.code = r.code;

-- Seed popular cities — match by db_name (canonical in DB) with unaccent fallback.
-- Schema: (country_code, db_name, en_name, rank). en_name is added to aliases for cross-language search.
WITH ranked(country_code, db_name, en_name, rk) AS (VALUES
  ('FR','Paris','Paris',1),('FR','Nice','Nice',2),('FR','Lyon','Lyon',3),('FR','Marseille','Marseille',4),('FR','Bordeaux','Bordeaux',5),
  ('ES','Barcelona','Barcelona',1),('ES','Madrid','Madrid',2),('ES','Sevilla','Seville',3),('ES','Valencia','Valencia',4),('ES','Málaga','Malaga',5),
  ('US','New York','New York',1),('US','Los Angeles','Los Angeles',2),('US','Las Vegas','Las Vegas',3),('US','Miami','Miami',4),('US','San Francisco','San Francisco',5),
  ('CN','Shanghai','Shanghai',1),('CN','Beijing','Beijing',2),('CN','Hong Kong','Hong Kong',3),('CN','Guangzhou','Guangzhou',4),('CN','Chengdu','Chengdu',5),
  ('IT','Rome','Rome',1),('IT','Venice','Venice',2),('IT','Florence','Florence',3),('IT','Milan','Milan',4),('IT','Naples','Naples',5),
  ('TR','Istanbul','Istanbul',1),('TR','Antalya','Antalya',2),('TR','Bodrum','Bodrum',3),('TR','İzmir','Izmir',4),('TR','Göreme','Cappadocia',5),
  ('MX','Cancun','Cancun',1),('MX','Mexico City','Mexico City',2),('MX','Playa del Carmen','Playa del Carmen',3),('MX','Tulum','Tulum',4),('MX','Guadalajara','Guadalajara',5),
  ('DE','Berlin','Berlin',1),('DE','Munich','Munich',2),('DE','Hamburg','Hamburg',3),('DE','Cologne','Cologne',4),('DE','Frankfurt','Frankfurt',5),
  ('TH','Bangkok','Bangkok',1),('TH','Phuket','Phuket',2),('TH','Chiang Mai','Chiang Mai',3),('TH','Pattaya','Pattaya',4),('TH','Krabi','Krabi',5),
  ('GB','London','London',1),('GB','Edinburgh','Edinburgh',2),('GB','Manchester','Manchester',3),('GB','Liverpool','Liverpool',4),('GB','Oxford','Oxford',5),
  ('AT','Vienna','Vienna',1),('AT','Salzburg','Salzburg',2),('AT','Innsbruck','Innsbruck',3),('AT','Graz','Graz',4),('AT','Hallstatt','Hallstatt',5),
  ('JP','Tokyo','Tokyo',1),('JP','Kyoto','Kyoto',2),('JP','Osaka','Osaka',3),('JP','Hiroshima','Hiroshima',4),('JP','Sapporo','Sapporo',5),
  ('GR','Athens','Athens',1),('GR','Firá','Santorini',2),('GR','Mýkonos','Mykonos',3),('GR','Thessaloníki','Thessaloniki',4),('GR','Ródos','Rhodes',5),
  ('MY','Kuala Lumpur','Kuala Lumpur',1),('MY','Penang','Penang',2),('MY','Langkawi','Langkawi',3),('MY','Malacca','Malacca',4),('MY','Kota Kinabalu','Kota Kinabalu',5),
  ('PT','Lisbon','Lisbon',1),('PT','Porto','Porto',2),('PT','Faro','Faro',3),('PT','Funchal','Funchal',4),('PT','Coimbra','Coimbra',5),
  ('NL','Amsterdam','Amsterdam',1),('NL','Rotterdam','Rotterdam',2),('NL','The Hague','The Hague',3),('NL','Utrecht','Utrecht',4),('NL','Eindhoven','Eindhoven',5),
  ('HK','Hong Kong','Hong Kong',1),('HK','Kowloon','Kowloon',2),
  ('SA','Riyadh','Riyadh',1),('SA','Jeddah','Jeddah',2),('SA','Mecca','Mecca',3),('SA','Medina','Medina',4),('SA','Dammam','Dammam',5),
  ('HU','Budapest','Budapest',1),('HU','Debrecen','Debrecen',2),('HU','Szeged','Szeged',3),('HU','Pecs','Pecs',4),('HU','Gyor','Gyor',5),
  ('CA','Toronto','Toronto',1),('CA','Vancouver','Vancouver',2),('CA','Montreal','Montreal',3),('CA','Quebec','Quebec',4),('CA','Calgary','Calgary',5),
  ('PL','Kraków','Krakow',1),('PL','Warsaw','Warsaw',2),('PL','Gdańsk','Gdansk',3),('PL','Wrocław','Wroclaw',4),('PL','Poznań','Poznan',5),
  ('CZ','Prague','Prague',1),('CZ','Brno','Brno',2),('CZ','Český Krumlov','Cesky Krumlov',3),('CZ','Ostrava','Ostrava',4),('CZ','Karlovy Vary','Karlovy Vary',5),
  ('RU','Moscow','Moscow',1),('RU','Saint Petersburg','Saint Petersburg',2),('RU','Kazan','Kazan',3),('RU','Sochi','Sochi',4),('RU','Yekaterinburg','Yekaterinburg',5),
  ('KR','Seoul','Seoul',1),('KR','Busan','Busan',2),('KR','Jeju','Jeju',3),('KR','Incheon','Incheon',4),('KR','Daegu','Daegu',5),
  ('EG','Cairo','Cairo',1),('EG','Hurghada','Hurghada',2),('EG','Sharm El Sheikh','Sharm El Sheikh',3),('EG','Luxor','Luxor',4),('EG','Alexandria','Alexandria',5),
  ('AE','Dubai','Dubai',1),('AE','Abu Dhabi','Abu Dhabi',2),('AE','Sharjah','Sharjah',3),('AE','Ras Al Khaimah','Ras Al Khaimah',4),('AE','Ajman','Ajman',5),
  ('MA','Marrakesh','Marrakech',1),('MA','Casablanca','Casablanca',2),('MA','Fès','Fes',3),('MA','Rabat','Rabat',4),('MA','Tangier','Tangier',5),
  ('ID','Denpasar','Bali',1),('ID','Jakarta','Jakarta',2),('ID','Yogyakarta','Yogyakarta',3),('ID','Bandung','Bandung',4),('ID','Surabaya','Surabaya',5),
  ('IE','Dublin','Dublin',1),('IE','Galway','Galway',2),('IE','Cork','Cork',3),('IE','Limerick','Limerick',4),('IE','Killarney','Killarney',5),
  ('BE','Brussels','Brussels',1),('BE','Bruges','Bruges',2),('BE','Antwerp','Antwerp',3),('BE','Ghent','Ghent',4),('BE','Liege','Liege',5),
  ('CH','Zurich','Zurich',1),('CH','Geneva','Geneva',2),('CH','Lucerne','Lucerne',3),('CH','Bern','Bern',4),('CH','Interlaken','Interlaken',5),
  ('SE','Stockholm','Stockholm',1),('SE','Gothenburg','Gothenburg',2),('SE','Malmö','Malmo',3),('SE','Uppsala','Uppsala',4),('SE','Lund','Lund',5),
  ('DK','Copenhagen','Copenhagen',1),('DK','Aarhus','Aarhus',2),('DK','Odense','Odense',3),('DK','Aalborg','Aalborg',4),('DK','Helsingør','Helsingor',5),
  ('NO','Oslo','Oslo',1),('NO','Bergen','Bergen',2),('NO','Tromsø','Tromso',3),('NO','Stavanger','Stavanger',4),('NO','Trondheim','Trondheim',5),
  ('FI','Helsinki','Helsinki',1),('FI','Rovaniemi','Rovaniemi',2),('FI','Tampere','Tampere',3),('FI','Turku','Turku',4),('FI','Oulu','Oulu',5),
  ('AU','Sydney','Sydney',1),('AU','Melbourne','Melbourne',2),('AU','Brisbane','Brisbane',3),('AU','Perth','Perth',4),('AU','Cairns','Cairns',5),
  ('NZ','Auckland','Auckland',1),('NZ','Queenstown','Queenstown',2),('NZ','Wellington','Wellington',3),('NZ','Christchurch','Christchurch',4),('NZ','Rotorua','Rotorua',5),
  ('IL','Jerusalem','Jerusalem',1),('IL','Tel Aviv','Tel Aviv',2),('IL','Eilat','Eilat',3),('IL','Haifa','Haifa',4),('IL','Nazareth','Nazareth',5),
  ('SG','Singapore','Singapore',1),
  ('VN','Hanoi','Hanoi',1),('VN','Ho Chi Minh City','Ho Chi Minh City',2),('VN','Da Nang','Da Nang',3),('VN','Hoi An','Hoi An',4),('VN','Nha Trang','Nha Trang',5),
  ('IN','New Delhi','New Delhi',1),('IN','Mumbai','Mumbai',2),('IN','Jaipur','Jaipur',3),('IN','Panaji','Goa',4),('IN','Agra','Agra',5),
  ('AR','Buenos Aires','Buenos Aires',1),('AR','Mendoza','Mendoza',2),('AR','Bariloche','Bariloche',3),('AR','Córdoba','Cordoba',4),('AR','Salta','Salta',5),
  ('BR','Rio de Janeiro','Rio de Janeiro',1),('BR','São Paulo','Sao Paulo',2),('BR','Salvador','Salvador',3),('BR','Florianopolis','Florianopolis',4),('BR','Foz do Iguaçu','Foz do Iguacu',5),
  ('CL','Santiago','Santiago',1),('CL','Valparaiso','Valparaiso',2),('CL','Punta Arenas','Punta Arenas',3),('CL','Viña del Mar','Vina del Mar',4),('CL','San Pedro de Atacama','San Pedro de Atacama',5),
  ('PE','Lima','Lima',1),('PE','Cusco','Cusco',2),('PE','Arequipa','Arequipa',3),('PE','Iquitos','Iquitos',4),('PE','Trujillo','Trujillo',5),
  ('ZA','Cape Town','Cape Town',1),('ZA','Johannesburg','Johannesburg',2),('ZA','Durban','Durban',3),('ZA','Pretoria','Pretoria',4),('ZA','Port Elizabeth','Port Elizabeth',5),
  ('KE','Nairobi','Nairobi',1),('KE','Mombasa','Mombasa',2),('KE','Malindi','Malindi',3),('KE','Diani','Diani',4),('KE','Naivasha','Naivasha',5),
  ('PH','Manila','Manila',1),('PH','Cebu City','Cebu City',2),('PH','Boracay','Boracay',3),('PH','Palawan','Palawan',4),('PH','Davao','Davao',5),
  ('HR','Dubrovnik','Dubrovnik',1),('HR','Split','Split',2),('HR','Zagreb','Zagreb',3),('HR','Hvar','Hvar',4),('HR','Zadar','Zadar',5),
  ('IS','Reykjavik','Reykjavik',1),('IS','Akureyri','Akureyri',2),('IS','Vík','Vik',3),('IS','Höfn','Hofn',4),('IS','Selfoss','Selfoss',5),
  ('BG','Sofia','Sofia',1),('BG','Plovdiv','Plovdiv',2),('BG','Varna','Varna',3),('BG','Burgas','Burgas',4),('BG','Veliko Tarnovo','Veliko Tarnovo',5),
  ('RO','Bucharest','Bucharest',1),('RO','Brasov','Brasov',2),('RO','Cluj-Napoca','Cluj-Napoca',3),('RO','Sibiu','Sibiu',4),('RO','Timisoara','Timisoara',5),
  ('UA','Kyiv','Kyiv',1),('UA','Lviv','Lviv',2),('UA','Odesa','Odesa',3),('UA','Kharkiv','Kharkiv',4),('UA','Dnipro','Dnipro',5),
  ('RS','Belgrade','Belgrade',1),('RS','Novi Sad','Novi Sad',2),('RS','Nis','Nis',3),('RS','Subotica','Subotica',4),
  ('SK','Bratislava','Bratislava',1),('SK','Košice','Kosice',2),('SK','Banská Bystrica','Banska Bystrica',3),
  ('SI','Ljubljana','Ljubljana',1),('SI','Bled','Bled',2),('SI','Maribor','Maribor',3),('SI','Piran','Piran',4),
  ('EE','Tallinn','Tallinn',1),('EE','Tartu','Tartu',2),('EE','Parnu','Parnu',3),
  ('LV','Riga','Riga',1),('LV','Jurmala','Jurmala',2),('LV','Daugavpils','Daugavpils',3),
  ('LT','Vilnius','Vilnius',1),('LT','Kaunas','Kaunas',2),('LT','Klaipeda','Klaipeda',3),
  ('CY','Nicosia','Nicosia',1),('CY','Limassol','Limassol',2),('CY','Paphos','Paphos',3),('CY','Larnaca','Larnaca',4),
  ('MT','Valletta','Valletta',1),('MT','Sliema','Sliema',2),('MT','St Julian''s','St Julian''s',3),('MT','Mdina','Mdina',4),
  ('LU','Luxembourg','Luxembourg',1),
  ('MC','Monaco','Monaco',1),('MC','Monte Carlo','Monte Carlo',2),
  ('AD','Andorra la Vella','Andorra la Vella',1),
  ('SM','San Marino','San Marino',1),
  ('VA','Vatican City','Vatican City',1),
  ('LI','Vaduz','Vaduz',1),
  ('JO','Amman','Amman',1),('JO','Wadi Musa','Petra',2),('JO','Aqaba','Aqaba',3),('JO','Wadi Rum','Wadi Rum',4),
  ('LB','Beirut','Beirut',1),('LB','Byblos','Byblos',2),('LB','Tripoli','Tripoli',3),('LB','Baalbek','Baalbek',4),
  ('QA','Doha','Doha',1),
  ('KW','Kuwait City','Kuwait City',1),
  ('BH','Manama','Manama',1),
  ('OM','Muscat','Muscat',1),('OM','Salalah','Salalah',2),('OM','Nizwa','Nizwa',3),
  ('IR','Tehran','Tehran',1),('IR','Isfahan','Isfahan',2),('IR','Shiraz','Shiraz',3),('IR','Yazd','Yazd',4),('IR','Mashhad','Mashhad',5),
  ('IQ','Baghdad','Baghdad',1),('IQ','Erbil','Erbil',2),('IQ','Basra','Basra',3),
  ('UZ','Tashkent','Tashkent',1),('UZ','Samarkand','Samarkand',2),('UZ','Bukhara','Bukhara',3),('UZ','Xiva','Khiva',4),
  ('GE','Tbilisi','Tbilisi',1),('GE','Batumi','Batumi',2),('GE','Kutaisi','Kutaisi',3),('GE','Mtskheta','Mtskheta',4),
  ('AM','Yerevan','Yerevan',1),('AM','Gyumri','Gyumri',2),('AM','Dilijan','Dilijan',3),
  ('AZ','Baku','Baku',1),('AZ','Ganja','Ganja',2),('AZ','Sheki','Sheki',3),
  ('KZ','Almaty','Almaty',1),('KZ','Astana','Astana',2),('KZ','Shymkent','Shymkent',3),
  ('KG','Bishkek','Bishkek',1),('KG','Osh','Osh',2),('KG','Karakol','Karakol',3),
  ('MN','Ulaanbaatar','Ulaanbaatar',1),
  ('TW','Taipei','Taipei',1),('TW','Kaohsiung','Kaohsiung',2),('TW','Taichung','Taichung',3),('TW','Tainan','Tainan',4),('TW','Hualien','Hualien',5),
  ('LK','Colombo','Colombo',1),('LK','Kandy','Kandy',2),('LK','Galle','Galle',3),('LK','Sigiriya','Sigiriya',4),('LK','Ella','Ella',5),
  ('NP','Kathmandu','Kathmandu',1),('NP','Pokhara','Pokhara',2),('NP','Lukla','Lukla',3),('NP','Chitwan','Chitwan',4),
  ('BD','Dhaka','Dhaka',1),('BD','Chittagong','Chittagong',2),('BD','Sylhet','Sylhet',3),
  ('PK','Islamabad','Islamabad',1),('PK','Karachi','Karachi',2),('PK','Lahore','Lahore',3),('PK','Peshawar','Peshawar',4),
  ('KH','Phnom Penh','Phnom Penh',1),('KH','Siem Reap','Siem Reap',2),('KH','Sihanoukville','Sihanoukville',3),('KH','Battambang','Battambang',4),
  ('LA','Vientiane','Vientiane',1),('LA','Luang Prabang','Luang Prabang',2),('LA','Vang Vieng','Vang Vieng',3),
  ('MM','Yangon','Yangon',1),('MM','Mandalay','Mandalay',2),('MM','Bagan','Bagan',3),('MM','Nyaungshwe','Inle Lake',4),
  ('BN','Bandar Seri Begawan','Bandar Seri Begawan',1),
  ('MV','Male','Male',1),
  ('DO','Santo Domingo','Santo Domingo',1),('DO','Punta Cana','Punta Cana',2),('DO','Puerto Plata','Puerto Plata',3),('DO','Samana','Samana',4),
  ('CU','Havana','Havana',1),('CU','Varadero','Varadero',2),('CU','Trinidad','Trinidad',3),('CU','Santiago de Cuba','Santiago de Cuba',4),
  ('JM','Kingston','Kingston',1),('JM','Montego Bay','Montego Bay',2),('JM','Negril','Negril',3),('JM','Ocho Rios','Ocho Rios',4),
  ('BS','Nassau','Nassau',1),('BS','Freeport','Freeport',2),
  ('BB','Bridgetown','Bridgetown',1),
  ('CR','San Jose','San Jose',1),('CR','Quepos','Manuel Antonio',2),('CR','Tamarindo','Tamarindo',3),('CR','Monteverde','Monteverde',4),
  ('PA','Panama City','Panama City',1),('PA','Bocas del Toro','Bocas del Toro',2),('PA','Boquete','Boquete',3),
  ('GT','Guatemala City','Guatemala City',1),('GT','Antigua','Antigua',2),('GT','Flores','Flores',3)
)
UPDATE public.geo_cities c
SET is_popular = true,
    popularity_rank = r.rk,
    aliases = (
      SELECT array_agg(DISTINCT a) FROM unnest(
        COALESCE(c.aliases, ARRAY[]::text[]) || ARRAY[r.en_name, r.db_name]
      ) a WHERE a IS NOT NULL AND a <> ''
    )
FROM ranked r
WHERE c.country_code = r.country_code
  AND (
    lower(c.name) = lower(r.db_name)
    OR lower(unaccent(c.name)) = lower(unaccent(r.db_name))
    OR lower(unaccent(c.name)) = lower(unaccent(r.en_name))
  );