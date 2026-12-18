# NIGHT RACE

Gece yarışı oyunu: 100 araçlık galeri, 3B araç modelleri, dizel/benzin/turbo/elektrik motor sesleri,
yükseltmeler ve **gerçek Socket.IO tabanlı çevrimiçi çok oyunculu mod** (oda kodu, 2–8 oyuncu, arkadaşlar).

- Web: React + Vite + Tailwind + Three.js → `dist/index.html` (tek dosya)
- Android: Capacitor ile sarılmış APK, **yatay (landscape) zorunlu**
- Sunucu: `server/index.js` (Node.js + Socket.IO + Express)

> Not: Bu proje **bot ile sahte çevrimiçi oyuncu göstermez**. Çok oyunculu mod için
> `server/index.js` sunucusunun çalışıyor olması gerekir. Tek oyunculu modda rakipler açıkça "BOT" olarak etiketlenir.

---

## 1. Sunucuyu çalıştırma (çok oyunculu için zorunlu)

```bash
npm install
node server/index.js           # varsayılan port 3001
# veya: PORT=8080 node server/index.js
```

Sağlık kontrolü: `http://localhost:3001/health`

### Sunucuyu internete açma (telefonunuzdan erişmek için)
Telefonun sunucuya erişebilmesi için sunucunun herkese açık bir adreste çalışması gerekir.
Ücretsiz/ucuz bir Node.js barındırma servisi kullanabilirsiniz (ör. Render, Railway, Fly.io):

- **Build command:** `npm install`
- **Start command:** `node server/index.js`
- Ortam değişkeni gerekmez (platform `PORT` değişkenini otomatik verir).
- Sunucu adresinizi (ör. `https://nightrace-server.onrender.com`) oyunun **Çok Oyunculu → Profil → Sunucu adresi** alanına yazıp **Kaydet**'e basın.

> Sunucu bellekte çalışır: yeniden başlatılınca odalar ve arkadaş listeleri sıfırlanır.
> Kalıcı hesap/veritabanı gerekiyorsa sonraki sürümde eklenebilir.

## 2. Web sürümünü derleme

```bash
npm install
npm run build        # dist/index.html üretir
npm run dev          # geliştirme sunucusu
```

Sunucu adresini derleme zamanında da verebilirsiniz: `.env.example` dosyasını `.env` olarak kopyalayıp
`VITE_SERVER_URL` değerini ayarlayın (oyun içinden de değiştirilebilir).

## 3. Android APK

### A) Bulut derlemesi (bilgisayar gerektirmez, GitHub Actions)
1. Projeyi bir GitHub deposuna yükleyin.
2. Depo sayfasında **Actions → Android APK → Run workflow** deyin.
3. Bittiğinde çalıştırmanın **Artifacts** bölümünden `NightRace-debug` dosyasını indirin (zip içinde `app-debug.apk`).
4. APK'yı telefonunuzda açın; "Bilinmeyen kaynaklardan yükleme" izni isteyecektir, izin verin ve kurun.

### B) Yerel derleme (Android Studio veya komut satırı)
```bash
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug     # android/app/build/outputs/apk/debug/app-debug.apk
```
Gereksinimler: JDK 21, Android SDK (platform 35, build-tools 35.0.0).

### Android'de yapılandırılanlar
- `screenOrientation="sensorLandscape"` → yalnızca yatay mod
- İnternet izni (`INTERNET`, `ACCESS_NETWORK_STATE`), `usesCleartextTraffic` (http sunucular için)
- Uygulama simgesi ve NIGHT RACE açılış ekranı (`resources/` klasöründen üretildi)
- Geri tuşu: yarıştan menüye döner
- Dokunmatik kontroller: sol ◀ ▶ (direksiyon), sağ FREN / GAZ; klavye de desteklenir

## 4. Oyun özeti

| Bölüm | Açıklama |
|---|---|
| Galeri | 20 marka × 5 = **100 araç**; marka filtresi, arama, sınıf filtresi, sahip olduklarım |
| Teknik özellikler | Model yılı, motor hacmi, yakıt, HP, Nm, maks. hız, 0-100, şanzıman, çekiş, ağırlık, turbo |
| 3B görünüm | Sürüklenerek döndürülebilir prosedürel 3B araç modelleri (sınıfa göre gövde profili) |
| Yükseltme | Motor (güç/tork), lastik (tutuş), hafifletme (kütle) — 3 kademe |
| Kilit | Araç sınıfına göre seviye kilidi (XP ile yükselir) |
| Tek oyunculu | 5 BOT rakip (etiketli), 3 tur |
| Çok oyunculu | Oda kodu, 2–8 oyuncu, senkron geri sayım, konum yayını, sunucu doğrulamalı sonuçlar, arkadaş kodu, yeniden bağlanma |

### Teknik değerler hakkında
Teknik veriler genel kaynaklardan derlenmiş **yaklaşık** değerlerdir; pazar ve motor versiyonuna göre farklılık gösterebilir.
Doğrulanamayan araçlar garajda **TAHMİNİ** etiketiyle işaretlenmiştir.

### Fizik hakkında
Sürüş modeli arcade tabanlıdır: güç/tork ve vites oranları, turbo gecikmesi, dizel düşük devir torku,
çekiş sistemine göre tutuş ve direksiyon davranışı, ağırlığın dönüşe etkisi. 0-100 km/s süreleri
kalibre edilmiş olup gerçek değerlere yakındır ancak birebir simülasyon değildir.

## 5. Proje yapısı

```
server/index.js          Socket.IO çok oyunculu sunucu
src/App.tsx              Menü, ekran yönetimi, yatay mod uyarısı
src/data/cars.ts         100 araç verisi ve teknik özellikler
src/game/track.ts        Kapalı gece pisti ve 3B pist modelleri
src/game/carModel.ts     Prosedürel 3B araç modelleri
src/game/physics.ts      Sürüş fiziği, vites, turbo, bot sürücü
src/game/audio.ts        Motor sesleri (benzin/dizel/turbo/elektrik)
src/game/Race.tsx        Yarış sahnesi, HUD, dokunmatik kontroller, çok oyunculu senkron
src/screens/Garage.tsx   Galeri, filtreler, 3B görüntüleyici, satın alma, yükseltme
src/screens/Multiplayer.tsx  Lobi, oda kodu, arkadaşlar, profil
src/net/client.ts        Socket.IO istemcisi, saat senkronu, yeniden bağlanma
src/native.ts            Capacitor: yatay kilit, geri tuşu, açılış ekranı
capacitor.config.ts      Android paket adı ve Capacitor ayarları
.github/workflows/       Bulut APK derlemesi
```
