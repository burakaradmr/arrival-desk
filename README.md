# Arrival Desk

![Arrival Desk: klinik, hasta ve şoförün telefon ekranları](docs/gorsel/kapak.png)

Yurt dışından tedaviye gelen hastayı havalimanında karşılama uygulaması. Klinik, hasta ve şoför aynı yolculuğu kendi telefonundan canlı izler.

[Canlı dene](https://arrivaldesk.burakkarademir.dev/sunum) · [Kurulum](#kurulum) · [CRM bağlantısı](CRM.md) · [Ayrıntılar](docs/NOTLAR.md)

## Bir karşılama nasıl geçiyor

![Klinik onaylıyor, araç haritada ilerliyor, hasta buluşma noktasına yürüyor](docs/gorsel/canli.gif)

Klinik onaylar, şoför yola çıkar, araç şehir haritasında ilerler. Hasta aracın kaç dakika uzakta olduğunu ve nereye yürüyeceğini görür. Kayıttaki sürüş hızlandırılmıştır, kişiler ve uçuş örnektir.

## Neden yaptım

Uçak rötar yapar, pasaport kuyruğu uzar, bagaj gecikir. Şoför iniş saatine göre yola çıkınca ya kendisi bekler ya da yorgun hasta onu bekler. Arrival Desk şoföre çıkış zamanını iki bilgiye bakarak söyler: hasta şu an nerede, araç kaç dakika uzakta.

```mermaid
flowchart LR
    A["Uçuş panosu"] --> D{"Şoför ne zaman çıkmalı?"}
    B["Hastanın bildirdiği aşama"] --> D
    C["Aracın gerçek yol süresi"] --> D
    D --> E["Bekle"]
    D --> F["Hazırlan"]
    D --> G["Şimdi çık"]
```

## Kim ne yapıyor

| | Ekranında ne var |
| --- | --- |
| Klinik | Karşılamayı onaylar, bütün transferleri tek listede izler, gerekirse şoförü değiştirir. |
| Hasta | İndiğini ve bagajını aldığını bildirir, aracı canlı izler. Yedi dil seçeneği vardır. |
| Şoför | Görevi kaydırarak kabul eder, çıkış zamanını görür, hastanın ekranındaki dört haneli kodla buluşmayı doğrular. |

Hasta ve şoför uygulama kurmaz, hesap açmaz. Kendilerine gelen bağlantıyı açarlar. Kod doğrulanınca konum paylaşımı iki tarafta da durur.

Klinik kendi CRM'ini kullanıyorsa aynı işleri [API ile](CRM.md) oradan yapabilir.

## Kurulum

Node.js 24 gerekir.

```bash
git clone https://github.com/burakaradmr/arrival-desk.git
cd arrival-desk
npm ci
OPEN_ACCESS=1 npm start
```

Tarayıcıda http://127.0.0.1:8037/sunum adresini aç. `OPEN_ACCESS=1` yalnız kendi bilgisayarında hesapsız denemek içindir. İnternete açmadan önce [klinik hesabı ve HTTPS adımlarını](docs/NOTLAR.md) oku.

<details>
<summary>Testleri çalıştır</summary>

```bash
npx playwright-core install chromium webkit
npm test
```

50 test var. Bir kısmı üç rolün ekranını Chromium ve WebKit'te baştan sona yürütür.

</details>

## Neyle yapıldı

Node.js, SQLite ve çerçevesiz JavaScript. Harita Leaflet ile çizilir. Yol süresini sunucu, OpenStreetMap yol ağı üzerinde Dijkstra ile hesaplar. Şoförün konumu dış bir harita servisine gönderilmez ve diske yazılmaz.

## Şu an nerede çalışıyor

İlk kurulum Antalya'da. Yol süresi Muratpaşa, Kepez, Konyaaltı, Aksu ve Döşemealtı'nı kapsıyor.

Karşılama akışı şehre bağlı değil. Yeni bir havalimanı için üç şey eklenmesi gerekiyor: şehrin yol ağı, terminal haritası ve o havalimanının uçuş panosu. Bunların Antalya dışında hazır bir sürümü henüz yok.

## Bilmen gerekenler

- Pilot çalışmadır, gerçek hasta bilgisi girme.
- Canlı trafik yok. Süreler ortalama hızlara ve terminal için varsayımlara dayanır.
- Web sayfası olduğu için telefon kilitlenince konum gönderimi durur.
- Buluşma kodu kimlik kanıtı değildir.

## Kaynaklar

Yol ve harita verisi © [OpenStreetMap katkıcıları](https://www.openstreetmap.org/copyright), ODbL 1.0. Araç görselleri temsilidir. Depoya henüz bir lisans eklenmedi.
