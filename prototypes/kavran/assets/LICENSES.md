# Varlık lisansları

Oyun çalışırken ağdan hiçbir şey indirmez; aşağıdaki dosyaların hepsi bu klasörde durur.

| Dosya | Ad ve yapımcı | Kaynak | Lisans |
| --- | --- | --- | --- |
| cliff_side_{diff,nor_gl,arm}_2k.jpg | Cliff Side, Poly Haven | https://polyhaven.com/a/cliff_side | CC0 |
| sandy_gravel_02_{diff,nor_gl,arm}_2k.jpg | Sandy Gravel 02, Poly Haven | https://polyhaven.com/a/sandy_gravel_02 | CC0 |
| models/armor.glb | SWAT, Quaternius | https://poly.pizza/m/Btfn3G5Xv4 | CC0 |
| models/rifle.glb | Scifi Assault Rifle, Quaternius | https://poly.pizza/m/j40c8VDdAQ | CC0 |
| models/kazici.glb | Robot Enemy, Quaternius | https://poly.pizza/m/1gNo5ezvmr | CC0 |
| models/siper.glb | Robot Enemy Large Gun, Quaternius | https://poly.pizza/m/mWojM4i2IH | CC0 |
| models/sapan.glb | Robot Enemy Flying Gun, Quaternius | https://poly.pizza/m/UDTM6X1y9a | CC0 |
| models/caylak.glb | Robot Enemy Flying, Quaternius | https://poly.pizza/m/lF3jeRJwiH | CC0 |
| ../vendor/three*.js, ../vendor/jsm | three.js 0.188.0 | https://github.com/mrdoob/three.js | MIT |

Modellerin renkleri oyun içinde Kavran paletine çevrilir; iticiler, sırt paketi, antenler, tüfek ve Siper kalkanı kodla eklenir.

## Uyarlanan kod (MIT)

Aşağıdaki depolardan kod parçaları Kavran'a uyarlanmıştır. Model, animasyon, doku ve ses alınmamıştır.

| Kavran'daki yer | Kaynak | Telif |
| --- | --- | --- |
| js/player.js: namlu alevi gölgelendiricisi | https://github.com/achrefelouafi/SoldierThirdPersonThreeJS (src/vfx/GunFX.js) | Copyright (c) 2026 mohamedachrefelouafi |
| js/main.js: omuz değiştiren kamera | https://github.com/achrefelouafi/SoldierThirdPersonThreeJS (src/core/CameraRig.js) | Copyright (c) 2026 mohamedachrefelouafi |
| js/combat.js: Siper'in öngörülü beşli yaylımı | https://github.com/wafley/tembaku (src/entities/boss/BossAttacks.ts) | Copyright (c) 2026 wafley |

MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

- `models/armor_kit.glb`: bu proje için `tools/armor_kit.py` betiğiyle Blender 5.3'te üretildi (kendi işimiz; dış kaynak yok).

- `facade/facade001_*`, `facade006_*`, `facade018a_*`, `facade020a_*`, `facade021a_*`, `facade023a_*` (color, normal, rough, metal; 1K JPG, yeniden sıkıştırıldı): ambientCG (ambientcg.com) Facade001, Facade006, Facade018A, Facade020A, Facade021A, Facade023A. Lisans: CC0 1.0.

- `../vendor/three-pinata.es.js`: three-pinata 2.0.1 (github.com/dgreenheck/three-pinata), Daniel Greenheck. Lisans: MIT.

- `sfx/*.wav` (26 dosya; mono 32 kHz'e çevrildi, ses düzeyi eşitlendi): "150 Combat Sound Effects" paketi (opengameart.org/node/195932). Kullanılan kaynaklar: Cosmo Myzrail Gorynych, CoMiGo's Bleeps and Bloops (shot, launch, missile, heavy, blast, glass, break, hit); Kenney, Sci-fi Sounds (exp, low); Kenney, Impact Sounds (thud). Lisans: CC0 1.0.

- `models/people/man.glb`, `suit.glb`, `dress.glb`, `casual.glb`, `business.glb`: Quaternius (poly.pizza: Man, Man in Suit, Woman in Dress, Casual Character, Business Man). Lisans: CC0 1.0.

- `models/cars/car1.glb`, `car2.glb`, `suv.glb`, `sport.glb`, `taxi.glb`, `models/trees/tree3.glb`: Quaternius (poly.pizza: Car, Car, SUV, Sports Car, Taxi, Tree). Lisans: CC0 1.0.
