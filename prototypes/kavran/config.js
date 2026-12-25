// KAVRAN - ayar tablosu. Dengeyi degistirmek icin yalnizca bu dosya duzenlenir.
// Her ayar { value, min, max, step } tasir ve kodda tune.<ad> ile okunur.

const t = (value, min, max, step = 1) => ({ value, min, max, step });

export const TUNE = {
  // ---- yer ----
  groundSpeed: t(10, 3, 14, 0.5), sprintSpeed: t(34, 15, 60, 1), groundAccel: t(14, 4, 40, 1), jumpSpeed: t(9, 4, 16, 0.5), gravity: t(24, 8, 40, 1),
  groundRegen: t(35, 5, 80, 5), groundRegenDelay: t(0.4, 0, 2, 0.1),
  // ---- asili ----
  hoverSpeed: t(13, 6, 24, 1), hoverRise: t(10, 4, 20, 1), hoverSink: t(12, 4, 20, 1), hoverAccel: t(5, 1, 12, 0.5), hoverCost: t(4, 0, 12, 0.5),
  // ---- seyir, boost, dalis ----
  cruiseSpeed: t(46, 20, 70, 1), cruiseAccel: t(1.6, 0.4, 5, 0.1), cruiseTurn: t(115, 40, 220, 5), cruiseCost: t(2.5, 0, 8, 0.5),
  boostSpeed: t(78, 40, 110, 1), boostCost: t(13, 4, 30, 1), boostUnlock: t(25, 5, 60, 5), boostAccel: t(2.8, 1, 6, 0.1),
  // hiz kademeleri: atesleme itisi, art yakici, akim birikimi, ses duvari, ruzgar tuneli
  boostKick: t(18, 0, 40, 1), kickCost: t(6, 0, 20, 1), kickCooldown: t(1.6, 0.3, 5, 0.1), overSpeed: t(128, 80, 180, 2), overRamp: t(2.6, 0.8, 6, 0.1), overCost: t(0.9, 0, 3, 0.1),
  surgeStep: t(9, 0, 25, 1), surgeMax: t(48, 0, 90, 2), surgeTime: t(18, 2, 40, 1), surgeFade: t(2, 0.5, 12, 0.5), foeRim: t(1.5, 0, 4, 0.1), surgeKill: t(4, 0, 15, 1), sonicSpeed: t(104, 70, 150, 2), jetSpeed: t(165, 100, 240, 5), speedCap: t(190, 120, 260, 5),
  diveSpeed: t(112, 50, 160, 1), diveGain: t(9, 0, 25, 1), divePitch: t(-20, -60, -5, 1), diveTurn: t(75, 30, 160, 5),
  glideSink: t(7, 2, 15, 0.5), glideSpeed: t(14, 6, 30, 1), stunTime: t(0.35, 0, 1, 0.05), crashDamage: t(6, 0, 60, 2),
  windRise: t(20, 5, 40, 1), windGain: t(25, 0, 60, 5),
  ceiling: t(760, 300, 1000, 10), ceilingWarn: t(700, 200, 950, 10), bound: t(1500, 800, 1800, 50),
  entryHeight: t(1500, 600, 3000, 50), entrySpeed: t(75, 40, 120, 5), entrySteer: t(48, 10, 90, 2), entryEndAgl: t(300, 100, 600, 10),
  // ---- dodge ----
  dodgeDist: t(15, 6, 26, 1), dodgeTime: t(0.3, 0.15, 0.7, 0.01), dodgeIframe: t(0.2, 0, 0.5, 0.01), dodgeCost: t(12, 0, 30, 1), dodgeCooldown: t(0.55, 0.1, 2, 0.05),
  // ---- kamera ----
  mouseSens: t(0.0022, 0.0006, 0.006, 0.0002), camSide: t(0.6, 0, 1.2, 0.05), camBank: t(9, 0, 25, 1), camShake: t(1, 0, 2, 0.1),
  // ---- oyuncu ----
  shield: t(100, 40, 250, 10), armor: t(150, 50, 400, 10), shieldDelay: t(4, 1, 10, 0.5), shieldRate: t(45, 10, 120, 5), respawnTime: t(1.8, 0.5, 5, 0.1),
  // ---- silahlar ----
  rifleDamage: t(28, 8, 60, 1), rifleRpm: t(540, 200, 900, 20), rifleMag: t(32, 10, 60, 1), rifleReload: t(1.9, 0.6, 4, 0.1), rifleSpread: t(0.004, 0, 0.02, 0.001),
  rifleSpreadGrow: t(0.0016, 0, 0.006, 0.0002), rifleSpreadMax: t(0.022, 0.004, 0.06, 0.002), rifleKick: t(0.0045, 0, 0.02, 0.0005), rifleRange: t(600, 200, 900, 20),
  rifleFalloffStart: t(180, 50, 400, 10), rifleFalloffEnd: t(420, 150, 800, 10), rifleFalloffMin: t(0.4, 0.1, 1, 0.05),
  bombDirect: t(220, 60, 500, 10), bombArea: t(120, 30, 300, 10), bombRadius: t(5, 2, 12, 0.5), bombMag: t(4, 1, 8, 1), bombRate: t(1, 0.3, 3, 0.1),
  bombSpeed: t(58, 30, 100, 2), bombGravity: t(14, 0, 30, 1), bombReload: t(2.1, 0.6, 4, 0.1),
  missileDamage: t(45, 10, 120, 5), missileLocks: t(6, 1, 8, 1), missileCooldown: t(12, 3, 30, 1), missileRange: t(260, 100, 500, 10),
  missileCone: t(0.8, 0.5, 0.98, 0.01), missileSpeed: t(55, 20, 100, 5), missileMaxSpeed: t(95, 40, 160, 5), missileTurn: t(420, 120, 720, 20),
  // ---- yeni silahlar: sacma, ray tufegi, simsek ----
  shotgunDamage: t(17, 5, 40, 1), shotgunPellets: t(10, 4, 16, 1), shotgunSpread: t(0.055, 0.01, 0.12, 0.005), shotgunMag: t(6, 2, 12, 1), shotgunRate: t(1.5, 0.5, 4, 0.1), shotgunReload: t(1.7, 0.6, 4, 0.1), shotgunRange: t(75, 30, 150, 5),
  railDamage: t(340, 100, 800, 10), railCharge: t(0.85, 0.3, 2, 0.05), railMag: t(3, 1, 6, 1), railReload: t(2.3, 0.6, 5, 0.1), railRange: t(800, 300, 1200, 20), railWidth: t(1.4, 0.4, 4, 0.1),
  arcDamage: t(210, 60, 500, 10), arcRange: t(90, 40, 160, 5), arcChains: t(3, 0, 6, 1), arcChainRange: t(24, 8, 50, 2), arcMag: t(100, 40, 200, 10), arcDrain: t(24, 8, 60, 2), arcReload: t(2, 0.6, 5, 0.1),
  airDamage: t(1.25, 1, 2, 0.05), slingDamage: t(1.5, 1, 3, 0.1),
  // ---- Bekciler ----
  maxEnemies: t(42, 6, 70, 1), groundTokens: t(2, 1, 6, 1), airTokens: t(2, 1, 6, 1), sightRange: t(120, 40, 250, 10), loseRange: t(280, 120, 500, 10),
  enemyHealth: t(1, 0.3, 3, 0.1), enemyDamage: t(1, 0.3, 3, 0.1),
  // ---- tur ----
  cores: t(3, 1, 3, 1), extractTime: t(2.5, 0.5, 6, 0.1), extractRange: t(8, 3, 20, 1), defendTime: t(90, 20, 180, 5), defendRadius: t(130, 60, 250, 10),
  waveEvery: t(18, 6, 40, 1), guardWake: t(420, 150, 800, 10), roamEvery: t(26, 8, 60, 2),
  // ---- ucus ekleri ----
  ringRadius: t(7, 4, 14, 0.5), ringGap: t(150, 80, 300, 10), ringHeight: t(42, 15, 90, 1), ringRespawn: t(25, 5, 90, 5), ringPressure: t(22, 0, 60, 2),
  ringSpeed: t(14, 0, 40, 2), comboTime: t(13, 2, 25, 0.5), comboPressure: t(3, 0, 10, 1),
  skimHeight: t(10, 4, 25, 1), skimMinSpeed: t(30, 10, 60, 2), skimGain: t(9, 0, 30, 1),
  slamMinSpeed: t(55, 30, 90, 5), slamRadius: t(16, 6, 30, 1), slamDamage: t(140, 20, 400, 10),
  shardCount: t(12, 0, 24, 1), shardPickup: t(5, 2, 12, 0.5), flockCount: t(7, 0, 16, 1),
  // ---- savas ekleri ----
  critMult: t(1.8, 1, 3, 0.1), critZone: t(0.42, 0.1, 0.9, 0.02), meleeDamage: t(110, 20, 300, 10), meleeRange: t(4.5, 2, 8, 0.5), meleeCooldown: t(0.8, 0.3, 2, 0.1),
  meleeKnock: t(14, 0, 30, 1), staggerHit: t(60, 20, 200, 5), staggerTime: t(0.55, 0, 1.5, 0.05), streakTime: t(5, 2, 10, 0.5), streakPressure: t(6, 0, 20, 1),
  eliteHealth: t(2.4, 1, 5, 0.1), eliteScale: t(1.4, 1, 2, 0.05), eliteDamage: t(1.3, 1, 2.5, 0.1), eliteChance: t(0.35, 0, 1, 0.05),
  // ---- harita ve tur ekleri ----
  archCount: t(7, 0, 14, 1), archPressure: t(30, 0, 60, 5), archSpeed: t(12, 0, 30, 2), crystalCount: t(26, 0, 60, 2), crystalPressure: t(18, 0, 50, 2), crystalRespawn: t(30, 5, 120, 5),
  nestCount: t(4, 0, 8, 1), nestSpawnEvery: t(16, 6, 40, 1), nestBonus: t(0.1, 0, 0.3, 0.01), cacheCount: t(8, 0, 14, 1), cacheTime: t(0.9, 0.3, 3, 0.1),
  raceRadius: t(8, 4, 14, 0.5), raceGates: t(9, 4, 16, 1), raceGap: t(115, 60, 200, 5), raceStartTime: t(7, 3, 15, 0.5), raceGateTime: t(3.4, 1, 8, 0.2),
  stormEvery: t(150, 40, 400, 10), stormTime: t(40, 10, 90, 5), stormFog: t(18, 1, 40, 1), stormSight: t(0.45, 0.1, 1, 0.05), stormPressure: t(5, 0, 20, 1),
  meteorEvery: t(95, 30, 300, 5), meteorFall: t(6, 2, 12, 0.5), relicTime: t(75, 20, 180, 5), relicBonus: t(0.05, 0, 0.3, 0.01),
  rockCount: t(14, 0, 30, 1), wallDist: t(13, 5, 30, 1), wallGain: t(9, 0, 30, 1), hitStop: t(0.07, 0, 0.15, 0.01),
  loopTime: t(1.15, 0.6, 2.5, 0.05), flipTime: t(0.8, 0.4, 2, 0.05), stuntCost: t(10, 0, 30, 1), stuntCooldown: t(0.4, 0, 2, 0.05), brakeSpeed: t(0.5, 0.2, 1, 0.05), brakeTurn: t(2.3, 1, 4, 0.1),
  slingTime: t(1.8, 0, 4, 0.1), chainTime: t(5, 2, 10, 0.5), chainPressure: t(4, 0, 12, 1),
  dayLength: t(540, 120, 1800, 30),
  // ---- sehir: yikim ----
  endlessFlight: t(1, 0, 1, 1), cityHp: t(2400, 300, 8000, 100), cityBullet: t(28, 5, 120, 1), cityBlast: t(3, 0.5, 10, 0.5), cityRam: t(4, 0, 12, 0.5), cityPeds: t(110, 0, 160, 10), cityCars: t(55, 0, 90, 5),
  alarmEvery: t(80, 30, 200, 10), perkMag: t(1.5, 1, 2.5, 0.1), perkBoost: t(0.7, 0.3, 1, 0.05), perkShield: t(50, 0, 150, 10),
};

// kodda kullanim: tune.cruiseSpeed
export const tune = new Proxy({}, { get: (_, k) => TUNE[k].value });

// Bekci tanimlari: can ve hasar tune.enemyHealth / tune.enemyDamage ile carpilir
export const ENEMIES = {
  kazici: { name: 'Kazıcı', air: false, hp: 220, speed: 11, radius: 2.4, height: 2.5, lift: 0, windup: 0.6, lungeSpeed: 30, lungeTime: 0.5, lungeRange: 15, damage: 30, boom: 'M', drop: 25 },
  siper: { name: 'Siper', air: false, hp: 420, speed: 3, radius: 3.2, height: 4.4, lift: 0, range: 70, fireEvery: 2.8, telegraph: 0.7, boltSpeed: 34, damage: 45, splash: 3.5,
    frontBlock: 0.15, fanEvery: 3, fan: [-0.28, -0.14, 0, 0.14, 0.28], fanLead: 0.85, fanDamage: 0.45, boom: 'L', drop: 50 },
  sapan: { name: 'Sapan', air: true, hp: 60, speed: 16, radius: 1.3, height: 2.3, lift: -1.15, orbit: 26, burst: 3, burstEvery: 1.4, boltSpeed: 70, damage: 6, boom: 'S', drop: 15 },
  yuva: { name: 'Yuva', air: false, still: true, hp: 700, speed: 0, radius: 4.2, height: 6.5, lift: 0, damage: 0, boom: 'L', drop: 60 },
  ari: { name: 'Arı', kin: 'sapan', tint: 0x7a2a22, air: true, hp: 35, speed: 27, radius: 1.1, height: 1.5, lift: -0.75, damage: 24, blast: 3.4, boom: 'S', drop: 8 },
  tasiyici: { name: 'Taşıyıcı', kin: 'siper', tint: 0x6a5a2a, convoy: true, air: false, hp: 900, speed: 5.5, radius: 3.6, height: 5.6, lift: 0, damage: 0, boom: 'L', drop: 120 },
  caylak: { name: 'Çaylak', air: true, hp: 350, speed: 46, radius: 3.4, height: 3.6, lift: -1.8, telegraph: 0.8, diveSpeed: 58, damage: 35, circle: 65, cooldown: 3, boom: 'M', drop: 30 },
};

export const EXPLOSIONS = {
  S: { radius: 2.5, sparks: 14, smoke: 4, shake: 0.2, light: 20 },
  M: { radius: 5, sparks: 26, smoke: 8, shake: 0.5, light: 45 },
  L: { radius: 11, sparks: 44, smoke: 14, shake: 0.9, light: 90 },
};

export const SCORE = [0, 1, 3, 9];

// Grafik kademeleri
export const TIERS = {
  dusuk: { name: 'Düşük', scale: 0.6, shadow: 0, bloom: false, subdiv: 1, particles: 0.5 },
  orta: { name: 'Orta', scale: 0.85, shadow: 1024, bloom: true, subdiv: 1, particles: 0.75 },
  yuksek: { name: 'Yüksek', scale: 1, shadow: 2048, bloom: true, subdiv: 2, particles: 1 },
  enyuksek: { name: 'En yüksek', scale: 1.5, shadow: 4096, bloom: true, subdiv: 2, particles: 1 },
};

export const KEYS = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', dive: 'KeyC', cruise: 'ShiftLeft',
  dodgeL: 'KeyQ', dodgeR: 'KeyE', loop: 'KeyZ', flip: 'KeyX', reload: 'KeyR', missile: 'KeyF', interact: 'KeyG', shoulder: 'KeyH', mute: 'KeyN', melee: 'KeyV',
  weapon1: 'Digit1', weapon2: 'Digit2', weapon3: 'Digit3', weapon4: 'Digit4', weapon5: 'Digit5', map: 'KeyM', photo: 'KeyP', mark: 'KeyB', fire: 'Mouse0', aim: 'Mouse2', pause: 'Escape',
};

export const SETTINGS = { tier: 'yuksek', sens: 1, invertY: false, shake: true, volume: 0.8, muted: false };

// Yerlesim: bes nokta (x, z, duzlestirilmis yukseklik, ic ve dis yaricap)
export const POIS = [
  { name: 'İniş Meydanı', x: -1020, z: 900, h: 62, r1: 70, r2: 210 },
  { name: 'Kırık Yelken', x: -300, z: -200, h: 34, r1: 80, r2: 220, core: true },
  { name: 'Havuz Kubbesi', x: 800, z: 500, h: 46, r1: 60, r2: 230, core: true },
  { name: 'İkiz İğne', x: 700, z: -900, h: 84, r1: 70, r2: 210, core: true },
  { name: 'Çıkış Kapısı', x: -900, z: -1000, h: 52, r1: 80, r2: 220, gate: true },
];
// Bolgeler: merkez, yaricap, pus rengi. Arazi rengi, bitki ortusu ve pus buna gore degisir.
export const BIOMES = [
  { id: 'salt', name: 'TUZ DÜZLÜĞÜ', x: 250, z: 1250, r: 520, fog: [0.86, 0.86, 0.84] },
  { id: 'wood', name: 'SİSLİ ORMAN VADİSİ', x: -700, z: 250, r: 520, fog: [0.5, 0.6, 0.52] },
  { id: 'sulf', name: 'KÜKÜRT GÖLLERİ', x: 1150, z: -300, r: 430, fog: [0.74, 0.72, 0.42] },
  { id: 'red', name: 'KIZIL KANYON', x: -250, z: -1150, r: 520, fog: [0.82, 0.56, 0.44] },
];
export const POOLS = []; // sehirde golet yok
export const WINDS = [
  { x: -620, z: 420, r: 16 }, { x: 150, z: 120, r: 16 }, { x: 360, z: -620, r: 16 }, { x: -520, z: -640, r: 16 },
  { x: 1050, z: -150, r: 16 }, { x: 300, z: 760, r: 16 }, { x: -1150, z: -250, r: 16 },
];

// Kayitlar: bulundukca sirayla okunur
export const LORE = [
  'Rüzgâr burada hiç durmaz. Biz durduk; hatamız buydu.',
  'İlk çekirdeği söktüğümüzde gökyüzü bir an sustu. Sonra Bekçiler uyandı.',
  'Basınç çekirdekleri makine değil. Büyüyorlar. Kökleri var.',
  'Gemi düştüğünde yarısı vadide kaldı, yarısı hâlâ yanıyor diyorlar.',
  'Kule, fırtınayı dinlemek için yapıldı. Fırtına da kuleyi dinliyordu.',
  'Bekçiler bizi öldürmek istemiyor. Yalnızca çekirdekleri geri istiyorlar.',
  'Tuz düzlüğü bir zamanlar denizdi. Rüzgâr suyu da aldı.',
  'Ormana giren sisin içinde sesler duyar. Hepsi kendi sesidir.',
  'Kükürt göllerinin üstünde uçma. Basınç orada nefes alamaz.',
  'Adalar bulutların üstünde nasıl duruyor? Altlarında çekirdek var. Dokunma.',
  'Kaburgalar bir hayvana ait değil. Bir gemiye ait. Canlı bir gemiye.',
  'Kapıyı açan çıkar. Kapıyı kapatan kalır. Sonuncumuz kapattı.',
  'Yuva gördüğünde uzaktan vur. Yakından bakarsan o da sana bakar.',
  'Çark döndükçe vadi nefes alır. Durduğu gün hepimiz gideriz.',
  'Gök taşları düşmüyor. Geri dönüyorlar.',
  'Akım halkalarını biz kurmadık. Biz yalnızca içinden geçmeyi öğrendik.',
  'Hızlandıkça gezegen seni sever. Yavaşlarsan fark eder.',
  'Köprünün altından ilk geçen pilotun adı hâlâ taşa kazılı. Okunmuyor.',
  'Gece, çekirdekler şarkı söyler. Kulaklığını çıkar, duyarsın.',
  'Şelalenin arkasına saklandım. Üç gün. Bekçiler suyu sevmiyor.',
  'Son kayıt bu. Zırhı bırakıyorum. Bulan uçsun.',
];
// Yan hedefler: her turda rastgele ucu secilir
export const QUESTS = [
  { key: 'air', n: 3, text: 'Yere değmeden 3 Bekçi öldür' }, { key: 'race', n: 1, text: 'Bir akım yarışı kazan' }, { key: 'logs', n: 4, text: '4 kayıt bul' },
  { key: 'chain', n: 4, text: '4’lü akrobasi zinciri yap' }, { key: 'tower', n: 2, text: '2 keşif kulesi aç' }, { key: 'sonic', n: 3, text: 'Ses duvarını 3 kez aş' },
  { key: 'convoy', n: 1, text: 'Konvoyu vur' }, { key: 'outpost', n: 1, text: 'Bir karakol ele geçir' }, { key: 'pillar', n: 2, text: '2 çatlak sütunu yık' },
  { key: 'jet', n: 2, text: '2 rüzgâr tünelini baştan sona sür' }, { key: 'speed', n: 520, text: '520 km/sa hıza ulaş' }, { key: 'secret', n: 2, text: '2 gizli yer bul' },
  { key: 'tunnel', n: 1, text: 'Bir kaburga geçidinden uç' }, { key: 'nest', n: 1, text: 'Bir yuva yık' },
];

// Metinler: ilk dil Turkce
export const TEXT = {
  title: 'KAVRAN', sub: 'Serbest dolaşım · yıkılabilir şehir', play: 'ATLA', settings: 'AYARLAR', back: 'GERİ', resume: 'DEVAM', toMenu: 'ANA MENÜ', again: 'YENİDEN İN',
  paused: 'DURAKLATILDI', loading: 'Yükleniyor', win: 'KALKIŞ BAŞARILI',
  states: { ground: 'YER', hover: 'ASILI', cruise: 'SEYİR', boost: 'BOOST', dive: 'DALIŞ', glide: 'SÜZÜLME', entry: 'ATMOSFER İNİŞİ', dead: '' },
  weapons: { rifle: 'TÜFEK', bomb: 'BOMBA ATAR', shotgun: 'SAÇMA', rail: 'RAY TÜFEĞİ', arc: 'ŞİMŞEK', missile: 'OMUZ FÜZESİ' }, charging: 'DOLUYOR', pierce: 'DELİP GEÇTİ',
  objEntry: 'İniş yönünü seç', objFree: 'SERBEST DOLAŞIM', cityDown: 'BİNA YIKILDI', cityStats: ['Yıkım', 'Bina', 'Araç', 'Yaya'], objCores: 'Basınç çekirdeklerini sök', objGate: 'Kapı açık: çık ya da kalan çekirdekleri al',
  objDefend: 'Kapıyı savun', objLaunch: 'Kapıda kalkışı başlat',
  extract: 'Çekirdeği sök', gateStart: 'Çıkış savunmasını başlat', gateLaunch: 'Kalkış', needCore: 'Kapı ilk çekirdekle açılır',
  coreTaken: 'ÇEKİRDEK SÖKÜLDÜ · Bekçi baskısı arttı', gateOpen: 'ÇIKIŞ KAPISI AÇILDI', outside: 'Kapıya geri dön',
  touch: { fire: 'ATEŞ', jump: 'BOOST', dive: 'DAL', cruise: 'SEYİR', missile: 'FÜZE', swap: 'SİLAH', loop: 'TAKLA', flip: 'DÖNÜŞ', map: 'HARİTA', rotate: 'Telefonu yan çevir',
    hint: 'Sol başparmak: hareket · Sağ taraf: sürükleyerek bak · SEYİR ile uçuşa geç, BOOST ile hızlan' },
  over: 'ART YAKICI', jetOn: 'RÜZGÂR TÜNELİ',
  boostLocked: 'Boost kilitli', ceiling: 'YÜKSEK HAVA AKIMI', storm: 'KUM FIRTINASI · geri dön', noFire: 'Bu hızda yalnızca füze', noTarget: 'Hedef yok',
  crash: 'ÇARPMA', reloading: 'ŞARJÖR', ready: 'HAZIR', perfect: 'TAM ZAMANINDA',
  sonic: 'SES DUVARI AŞILDI', pillar: 'SÜTUN ÇÖKTÜ', tower: 'KEŞİF KULESİ AÇILDI · çevre haritaya işlendi', towerName: 'Keşif kulesi', jet: 'RÜZGÂR TÜNELİ', jetDone: 'TÜNEL SÜRÜŞÜ', ribs: 'KABURGA GEÇİDİ',
  secret: 'GİZLİ YER BULUNDU', log: 'KAYIT', logName: 'Kayıt', capture: 'Karakolu ele geçir', captured: 'KARAKOL ELE GEÇİRİLDİ · yeniden doğma ve ikmal noktası', guards: 'Karakol Bekçisi kaldı:', convoy: 'KONVOY VURULDU · ikmal ve +300',
  geyser: 'GAYZER', draft: 'HAVA BOŞLUĞU · aşağı çekiyor', gas: 'GAZ CEBİ · basınç düşüyor', cell: 'ŞİMŞEK FIRTINASI', cellName: 'Şimşek', quests: 'YAN HEDEFLER', questDone: 'YAN HEDEF TAMAM', wayName: 'İşaret',
  mapHint: 'Fare: imleç · Sol tık: işaret koy / kaldır · M: kapat', photo: 'FOTOĞRAF MODU · WASD, Boşluk, C: hareket · Shift: hızlı · P: çık',
  endLogs: 'Kayıt', endSecrets: 'Gizli yer', endTowers: 'Keşif kulesi', endOutposts: 'Karakol', endTop: 'En yüksek hız', endQuests: 'Yan hedef', ring: 'AKIM', skim: 'SIYIRMA · basınç doluyor', slam: 'ÇARPMA DALGASI', shard: 'YANKI',
  arch: 'KEMER GEÇİŞİ', crystal: 'BASINÇ KRİSTALİ', cache: 'İkmal sandığını aç', cacheGot: 'İKMAL · zırh onarıldı, cephane doldu', nestDown: 'YUVA YIKILDI · hasar +%10',
  streak: 'SERİ', alarm: 'ALARM', elite: 'ZIRHLI BEKÇİ', melee: 'TEKME', perks: ['ŞARJÖR GENİŞLEDİ', 'BOOST UCUZLADI', 'KALKAN GÜÇLENDİ'],
  race: 'YARIŞ', raceStart: 'Akım yarışı', raceGo: 'YARIŞ BAŞLADI', raceWon: 'YARIŞ TAMAM', raceLost: 'Süre doldu', storm: 'KUM FIRTINASI: görüş düştü, Bekçiler geç fark eder', stormEnd: 'Fırtına dindi',
  meteor: 'GÖK TAŞI DÜŞÜYOR', relic: 'Kalıntı', relicGot: 'KALINTI: HASAR +%5', relicGone: 'Kalıntı söndü', wall: 'DUVAR SIYIRMA', endRaces: 'Yarış', endRelics: 'Kalıntı',
  stunt: 'AKROBASİ', trickRoll: 'VARİL', trickLoop: 'TAKLA', trickFlip: 'TERS DÖNÜŞ', trickSling: 'SAPAN ÇIKIŞI', trickBrake: 'KESKİN DÖNÜŞ', endStunts: 'En uzun akrobasi zinciri',
  endPoints: 'Toplam puan', endBest: 'En iyi', endNests: 'Yuva', endStreak: 'En uzun seri',
  endCores: 'Çekirdek', endScore: 'Puan', endTime: 'Süre', endKills: 'Bekçi', endDeaths: 'Ölüm', endRings: 'Akım halkası', endShards: 'Yankı',
  controls: [
    ['W A S D', 'Hareket'], ['Fare', 'Bakış ve uçuş yönü'], ['Boşluk', 'Yerden kalk · havada asılı kal ve yüksel · seyirde boost; basılı tuttukça art yakıcı'],
    ['Shift', 'Yerde basılı tut: iticili hızlı koşu · havada seyir uçuşu aç / kapa'], ['C', 'Alçal · seyirde basılı tut: dalış'], ['Q / E', 'Sola / sağa dodge · uçarken varil dönüşü'], ['Z', 'Uçarken takla (dikey halka)'], ['X', 'Uçarken ters dönüş (yarım halka, 180°)'], ['S', 'Uçarken hava freni: keskin dönüş'],
    ['Sol tık / Sağ tık', 'Ateş / nişan'], ['1 / 2 / 3 / 4 / 5', 'Tüfek / bomba atar / saçma / ray tüfeği (basılı tut, bırak) / şimşek'], ['F', 'Omuz füzesi'], ['V', 'Yakın dövüş tekmesi'], ['R', 'Şarjör'],
    ['G', 'Etkileşim (basılı tut)'], ['B', 'Baktığın yere işaret koy'], ['H', 'Kamerayı karşı omuza al'], ['M', 'Harita (fareyle imleç, sol tık işaret)'], ['P', 'Fotoğraf modu'], ['N', 'Sesi kapat'], ['Esc', 'Duraklat'],
  ],
  tierLabel: 'Grafik', sensLabel: 'Fare hassasiyeti', invertLabel: 'Dikey ekseni çevir', shakeLabel: 'Kamera sarsıntısı', volumeLabel: 'Ses', on: 'Açık', off: 'Kapalı',
};
