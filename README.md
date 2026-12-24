# Arrival Desk

![Arrival Desk: klinik, hasta ve şoförün telefon ekranları](docs/gorsel/kapak.png)

Yurt dışından tedaviye gelen hastanın Antalya Havalimanı'nda karşılanmasını takip eden web uygulaması. Klinik, hasta ve şoför aynı yolculuğu kendi telefonundan canlı görür.

[Canlı dene](https://arrivaldesk.burakkarademir.dev/sunum) · [CRM bağlantısı](CRM.md) · [Ayrıntılar ve sürüm notları](docs/NOTLAR.md)

## Neden yaptım

Uçak rötar yapar, pasaport kuyruğu uzar, bagaj gecikir. Şoför iniş saatine göre yola çıkınca ya kendisi bekler ya da yorgun hasta onu bekler. Arrival Desk şoföre ne zaman çıkacağını, hastanın terminalde nerede olduğuna ve aracın gerçek yol süresine bakarak söyler.

## Nasıl çalışır

![Klinik onaylar, şoför yola çıkar, hasta noktaya yürür](docs/gorsel/akis.png)

1. Klinik uçuşu ve aracı kontrol edip karşılamayı onaylar. Uçuşlar havalimanının herkese açık panosundan okunur.
2. Şoför görevi kaydırarak kabul eder ve yola çıkar. Araç Antalya haritasında ilerler, kalan dakika ve kilometre güncellenir.
3. Hasta indiğini ve bagajını aldığını bildirir, buluşma noktasına yürüyeceği yönü görür.
4. Buluşunca şoför hastanın ekranındaki dört haneli kodu girer. Konum paylaşımı iki tarafta da durur.

Hasta ve şoför uygulama kurmaz, hesap açmaz. Gelen bağlantıyı açmaları yeterli. Ekranlar yedi dilde çalışır.

## Kurulum

Node.js 24 gerekir.

```bash
git clone https://github.com/burakaradmr/arrival-desk.git
cd arrival-desk
npm ci
OPEN_ACCESS=1 npm start
```

http://127.0.0.1:8037/sunum adresini aç. `OPEN_ACCESS=1` hesapsız yerel deneme içindir, internete açık sunucuda kullanma. Klinik hesabı açma ve HTTPS adımları [ayrıntılarda](docs/NOTLAR.md).

Testler için:

```bash
npx playwright-core install chromium webkit
npm test
```

50 test var. Bir kısmı üç rolün ekranını Chromium ve WebKit'te baştan sona yürütür.

## Neyle yapıldı

Node.js, SQLite ve çerçevesiz JavaScript. Harita Leaflet ile çizilir. Yol süresi, 147 bin noktalı Antalya yol ağında Dijkstra ile sunucuda hesaplanır, şoförün konumu dış bir harita servisine gönderilmez.

## Bilmen gerekenler

- Pilot çalışmadır. Gerçek hasta bilgisi girme.
- Yalnız Antalya Havalimanı dış hatlar gelişi ve merkezdeki beş ilçe desteklenir.
- Canlı trafik yok. Yol süreleri ortalama hızlara, terminal süreleri varsayıma dayanır.
- Web sayfası olduğu için telefon kilitlenince konum gönderimi durur.
- Buluşma kodu kimlik kanıtı değildir.

## Kaynaklar

Yol ve harita verisi © [OpenStreetMap katkıcıları](https://www.openstreetmap.org/copyright), ODbL 1.0. Araç görselleri temsilidir. Bu depoya henüz bir lisans eklenmedi.
