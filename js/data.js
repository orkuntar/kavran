// KAVRAN demo - veri tablolari. Denge icin kod degismez, yalnizca bu dosya degisir.
// Sayilar plandaki baslangic degerleridir.

export const FLIGHT = {
  groundSpeed: 7, groundAccel: 0.12, jumpV: 8.5, gravity: 22, groundGain: 35, groundDelay: 0.4,
  hoverSpeed: 12, hoverUp: 9, hoverDown: 12, hoverAccel: 0.20, hoverTurn: 240, hoverCost: 4,
  cruiseSpeed: 38, cruiseAccel: 0.35, cruiseTurn: 90, cruiseCost: 2.5, lowAlt: 8,
  boostSpeed: 62.5, boostAccel: 0.25, boostTurn: 55, boostCost: 14, boostLock: 25,
  diveSpeed: 75, diveAccel: 0.8, diveTurn: 70, diveGain: 8, diveMinPitch: -20, diveHold: 0.35, diveMinAgl: 15,
  windUp: 18, windGain: 25, glideSink: 6, glideSpeed: 10,
  stunTime: 0.3, slideSin: 0.707,
  ceiling: 600, ceilingWarn: 500, bound: 1500, stormDepth: 250,
  inputBuffer: 0.12, coyote: 0.10,
  entryHeight: 2600, entrySpeed: 72, entrySteer: 45, entryEndAgl: 380,
};

export const DODGE = {
  // pvp satirlari ileride ag kipinde kullanilmak uzere ayri tutulur
  thrust: { dist: 14, time: 0.28, iframe: 0.18, iframePvp: 0.10, cost: 12, cooldown: 0.5 },
  roll: { dist: 16, time: 0.55, iframe: 0.22, iframePvp: 0.12, cost: 15, cooldown: 0.7 },
  perfect: 0.12,
};

export const CAMERA = {
  ground: { dist: 3.2, fov: 80 }, hover: { dist: 4.2, fov: 85 }, cruise: { dist: 5.5, fov: 92 },
  boost: { dist: 6.5, fov: 102 }, dive: { dist: 6.0, fov: 98 }, aim: { dist: 1.8, fov: 55 },
  entry: { dist: 9, fov: 95 }, dead: { dist: 6, fov: 80 },
  boostIn: 0.25, boostOut: 0.6, maxBank: 8, armorBank: 45, radius: 0.2,
};

export const WEAPONS = {
  rifle: { name: 'TÜFEK', damage: 28, mag: 32, rpm: 540, falloffStart: 180, falloffEnd: 420, falloffMin: 0.4,
    reload: 1.9, reloadEmpty: 2.4, spread: 0.004, spreadGrow: 0.0016, spreadMax: 0.022, kick: 0.0045, range: 600 },
  launcher: { name: 'BOMBA ATAR', direct: 220, area: 120, radius: 4.5, mag: 4, rate: 1, speed: 55, gravity: 14,
    reload: 1.9, reloadEmpty: 2.4, kick: 0.02 },
  missile: { name: 'OMUZ FÜZESİ', damage: 45, maxLocks: 6, cooldown: 12, range: 260, cone: 0.80,
    speed: 50, accel: 50, maxSpeed: 90, turn: 420, lockTimePvp: 1.2 },
  weakMult: 2.5, limbMult: 0.75,
};

export const PLAYER = { shield: 100, armor: 150, shieldDelay: 4, shieldRate: 45, respawn: 1.8 };

export const ENEMIES = {
  kazici: { name: 'Kazıcı', ground: true, hp: 220, speed: 11, radius: 2.6, windup: 0.6, lungeSpeed: 30, lungeTime: 0.5,
    lungeRange: 15, damage: 30, boom: 'M', drop: 1, dropAmount: 25 },
  siper: { name: 'Siper', fanEvery: 3, fan: [-0.28, -0.14, 0, 0.14, 0.28], fanLead: 0.85, fanDamage: 0.45, ground: true, hp: 420, speed: 3, radius: 3.4, range: 60, fireEvery: 2.8, telegraph: 0.7,
    boltSpeed: 28, damage: 45, splash: 25, splashR: 3.5, frontBlock: 0.1, frontArea: 0.3, boom: 'L', drop: 1, dropAmount: 50 },
  sapan: { name: 'Sapan', ground: false, hp: 60, speed: 16, radius: 1.2, orbit: 26, burst: 3, burstEvery: 1.3,
    boltSpeed: 70, damage: 5, boom: 'S', drop: 0.25, dropAmount: 15 },
  caylak: { name: 'Çaylak', ground: false, hp: 350, speed: 50, radius: 3.6, telegraph: 0.7, diveSpeed: 56, damage: 35,
    circle: 65, cooldown: 3, boom: 'M', drop: 1, dropAmount: 30 },
};

export const AI = {
  maxEnemies: 24, groundTokens: 2, airTokens: 2,
  hearBoost: 120, hearCruise: 50, hearHover: 32, hearGround: 18, sight: 110, sightSneak: 55,
  alertTime: 1.2, loseDist: 280, loseTime: 6, searchTime: 8, nearThink: 0.1, farThink: 0.35, nearDist: 60,
};

export const EXPLOSIONS = {
  S: { radius: 2, smoke: 1.2, debris: 4, shake: 0.25, hitstop: 0 },
  M: { radius: 5, smoke: 2.5, debris: 10, shake: 0.55, hitstop: 0.04 },
  L: { radius: 12, smoke: 5, debris: 24, shake: 1.0, hitstop: 0.07 },
  maxLarge: 3,
};

// ucus ve acik dunya ekleri
export const EXTRAS = {
  ringR: 7, ringGap: 150, ringWeave: 45, ringAgl: 42, ringRespawn: 25, ringPressure: 22, ringSpeed: 14, comboTime: 7, comboPressure: 3, // akim halkalari
  skimAgl: 10, skimMinSpeed: 30, skimPressure: 9, // yer siyirma: basinc / sn
  slamMinSpeed: 55, slamRadius: 16, slamDamage: 140, // carpma dalgasi
  shards: 12, shardPick: 5, flocks: 7, flockSize: 16,
  T: { ring: 'AKIM', skim: 'SIYIRMA · basınç doluyor', slam: 'ÇARPMA DALGASI', shard: 'YANKI' },
};

export const ROUND = {
  cores: 3, score: [0, 1, 3, 9], extractTime: 2.5, extractRange: 7, defendTime: 90, defendRadius: 130,
  waveEvery: 18, guardWake: 480, roamEvery: 26,
};

// Grafik kademeleri: tarayicida Nanite/Lumen yerine cozunurluk, golge, parcacik ve parlama
export const TIERS = {
  dusuk: { name: 'Düşük', scale: 0.6, shadow: 0, bloom: false, particles: 0.5, far: 6500 },
  orta: { name: 'Orta', scale: 0.8, shadow: 1024, bloom: false, particles: 0.75, far: 8000 },
  yuksek: { name: 'Yüksek', scale: 1.0, shadow: 2048, bloom: true, particles: 1, far: 9000 },
  enyuksek: { name: 'En yüksek', scale: 1.5, shadow: 4096, bloom: true, particles: 1, far: 9000 },
};

export const KEYS = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', dive: 'KeyC', cruise: 'ShiftLeft',
  dodgeL: 'KeyQ', dodgeR: 'KeyE', reload: 'KeyR', missile: 'KeyF', interact: 'KeyG', shoulder: 'KeyH', weapon1: 'Digit1', weapon2: 'Digit2',
  fire: 'Mouse0', aim: 'Mouse2',
};

export const SETTINGS = {
  tier: 'orta', bloom: 'auto', sens: 1, invertY: false, cruiseHold: false,
  fovFx: true, shake: true, bank: true, speedLines: true,
  volMaster: 0.8, volSfx: 0.9, volMusic: 0.5, volAmbient: 0.7, keys: { ...KEYS },
};

// Ceviri tablosu: ilk dil Turkce
export const T = {
  title: 'KAVRAN', sub: 'Rüzgâr gezegeni · ilk demo', jump: 'ATLA', settings: 'AYARLAR', quit: 'ÇIK', bye: 'Oyun kapandı. Sekmeyi kapatabilirsin.', back: 'GERİ', resume: 'DEVAM',
  toMenu: 'ANA MENÜ', again: 'YENİDEN İN', paused: 'DURAKLATILDI', skip: 'Geçmek için tıkla',
  keyNames: { forward: 'İleri', back: 'Geri', left: 'Sol', right: 'Sağ', jump: 'Zıpla / Yüksel / Boost', dive: 'Alçal / Dalış',
    cruise: 'Seyir', dodgeL: 'Sola dodge', dodgeR: 'Sağa dodge', reload: 'Şarjör', missile: 'Omuz füzesi', interact: 'Etkileşim', shoulder: 'Omuz değiştir',
    weapon1: 'Tüfek', weapon2: 'Bomba atar', fire: 'Ateş', aim: 'Nişan' },
  states: { ground: 'YER', hover: 'ASILI', cruise: 'SEYİR', boost: 'BOOST', dive: 'DALIŞ', glide: 'SÜZÜLME', entry: 'ATMOSFER İNİŞİ', dead: '' },
  objEntry: 'İniş yerini seç', objCores: 'Basınç çekirdeklerini sök', objGate: 'Kapı açık: çıkabilir ya da kalan çekirdekleri alabilirsin',
  objDefend: 'Kapıyı savun', objLaunch: 'Kapıda kalkışı başlat', gateStart: 'Çıkış savunmasını başlat', gateLaunch: 'Kalkış',
  extract: 'Çekirdeği sök', coreTaken: 'ÇEKİRDEK SÖKÜLDÜ · Bekçi baskısı arttı', gateOpen: 'ÇIKIŞ KAPISI AÇILDI',
  coreDropped: 'Çekirdek düştü', corePicked: 'Çekirdek geri alındı', perfect: 'TAM ZAMANINDA', noTarget: 'Hedef yok',
  boostLocked: 'Boost kilitli', ceiling: 'YÜKSEK HAVA AKIMI', storm: 'KUM FIRTINASI · geri dön', outside: 'Kapıya geri dön',
  noFire: 'Bu hızda yalnızca füze', stunned: 'ÇARPMA', reloading: 'ŞARJÖR', ready: 'HAZIR', needCore: 'Kapı ilk çekirdekle açılır',
  endWin: 'KALKIŞ BAŞARILI', endCores: 'Çekirdek', endScore: 'Puan', endTime: 'Süre', endKills: 'Bekçi', endDeaths: 'Ölüm',
  poi: ['İniş Sekisi', 'Kırık Yelken', 'Havuz Kubbesi', 'İkiz İğne', 'Çıkış Kapısı'],
};
