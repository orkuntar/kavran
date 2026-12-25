# Kavran

Rüzgâr gezegeninde geçen, tarayıcıda çalışan üçüncü şahıs uçuş ve savaş demosu. Three.js ve WebGL 2 ile yazıldı; derleme adımı yok.

**Oyna:** https://orkuntar.github.io/kavran/ (yeni sürüm; eski sürüm: https://orkuntar.github.io/kavran/eski.html)

## Kontroller

| Eylem | Tuş |
| --- | --- |
| Hareket | W A S D |
| Zıpla, yüksel, seyirde boost | Boşluk |
| Seyir aç / kapa | Shift |
| Alçal, basılı tut: dalış | C |
| Sola / sağa dodge | Q / E |
| Ateş / nişan | Sol tık / Sağ tık |
| Tüfek / bomba atar | 1 / 2 |
| Omuz füzesi | F |
| Şarjör | R |
| Etkileşim (basılı tut) | G |
| Kamerayı karşı omuza al | H |
| Duraklat | Esc |

## Uçuş ve dünya özellikleri

- **Akım halkaları:** içinden geçince basınç ve hız verir; art arda geçince zincir büyür.
- **Yer sıyırma:** yere 10 m'den yakın ve hızlı uçmak basıncı doldurur.
- **Çarpma dalgası:** dalıştan yere hızlı iniş çevredeki Bekçilere hasar verir.
- **Yankılar:** tepelere saklı 12 parça; her biri kalkanı ve basıncı doldurur.

## Yerelde çalıştırma

```
python -m http.server 8765
```

Sonra `http://localhost:8765` adresini aç.

## Varlıklar ve lisanslar

Dokular Poly Haven'dan, modeller Quaternius'tan (Poly Pizza üzerinden) alındı; hepsi CC0. Three.js MIT lisanslıdır. Tam liste: [assets/LICENSES.md](assets/LICENSES.md).
