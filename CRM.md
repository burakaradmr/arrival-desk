# Arrival Desk · CRM bağlantısı

Klinik masasına transfer göndermek ve durumunu takip etmek için CSV veya REST API kullanılır. Her iki yol aynı transfer kodlarını ve klinik onayını kullanır. Sağlık verisi, hasta adı, pasaport numarası ya da iletişim bilgisi göndermeyin. Bu sürüm bir pilot uygulamadır.

## CSV ile başlama

1. **Klinik masası** menüsünde bir masa oluşturun veya katılım koduyla bağlanın. Koordinatlar dosyada yoksa önce haritadan buluşma noktasını seçin.
2. Masa adına, ardından **CRM bağlantısı → CSV aktarımı** seçeneğine basın. [Örnek CSV](ornek-transfer.csv) yalnızca kurgusal bir kayıt içerir. Örnek koordinat resmî karşılama alanı değildir.
3. Başlık satırlı UTF-8 dosyası seçin. Virgül ve noktalı virgül desteklenir. Sınırlar 500 KB, 80 sütun, 50 kayıt ve eşleştirilmiş istek için 65.536 karakterdir. Uzun içerikleri daha küçük dosyalara bölün.
4. Sütun eşleşmelerini kontrol edin. Eşleştirilmeyen sütunlar tarayıcıda kalır. Enlem ve boylam yerine seçili harita noktasını tüm kayıtlar için kullanabilirsiniz. Terminal sütununu eşleştirdiyseniz farklı terminaldeki satırlar reddedilir. Farklı terminaller için ayrı dosyalar veya satır bazında koordinat kullanın.
5. **Aktarımı kontrol et** ile yeni ve mevcut kayıt sayılarını görün. **Onaya gönder** kayıtları oluşturur. Hatalı bir satır veya yinelenen kod varsa dosya yazılmaz. Her transferi klinik panelinde ayrı onaylayın.
6. **CRM durumlarını indir** ile API ve CSV üzerinden gelen transferlerin güncel durumlarını indirin. Durum dosyası yeni transfer oluşturma şablonundan farklıdır.

## API bağlantısı

Ana cihazda **Masa adı → CRM bağlantısı → API bağlantısı** yolunu açın. Anahtar bir kez gösterilir. CRM sunucusunda gizli ayar olarak saklayın. Anahtar yenilendiğinde, iptal edildiğinde, ana cihaz oturumunu kapattığında veya ana cihazın yedi günlük oturumu dolduğunda önceki anahtar geçersiz olur. Yeni anahtar ana cihazın kalan oturum süresini devralır.

[OpenAPI 3.0 tanımı](public/openapi.json) uygulamada da /openapi.json adresinde sunulur. CRM sunucusu Arrival Desk adresine erişebilmelidir. Mevcut Tailscale adresi yalnızca özel ağa erişimi olan sistemlerden kullanılabilir. İnternet bağlantısında HTTPS kullanın. Anahtarı web sayfasına, kaynak koduna, URL'ye veya dosyaya gömmeyin.

| İstek | Kullanım |
| --- | --- |
| POST /api/v1/transfers | Tek transfer oluşturur. Yeni kayıt 201, aynı kod ve aynı veri 200 döner. |
| GET /api/v1/transfers/{externalId} | Bu masaya ait tek kodun durumunu verir. |
| GET /api/v1/transfers | Bu masanın API ve CSV kayıtlarını rows dizisinde döner. |

Örnek isteklerde ARRIVAL_URL sunucu kök adresini, ARRIVAL_KEY ise gizli anahtarı temsil eder. Koordinatlar deneme amaçlıdır.

```bash
curl --fail-with-body "$ARRIVAL_URL/api/v1/transfers" \
  -H "Authorization: Bearer $ARRIVAL_KEY" \
  -H "Content-Type: application/json" \
  --data '{"externalId":"TEST-001","terminal":"T2","driver":"Deniz","plate":"07 DEMO","lat":36.90021,"lng":30.80166,"vehicle":"V-Class"}'

curl --fail-with-body "$ARRIVAL_URL/api/v1/transfers/TEST-001" \
  -H "Authorization: Bearer $ARRIVAL_KEY"
```

| Alan | Açıklama |
| --- | --- |
| externalId | Zorunlu. Her transfer için farklı, anonim bir kod. 1–80 karakter. İngilizce harf veya rakamla başlar. Tire, nokta ve alt çizgi kullanılabilir. |
| driver, plate | Şoför ve plaka zorunlu. En çok 40 ve 15 karakter. |
| terminal, lat, lng | T1 veya T2, ondalık enlem ve boylam. AYT pilot sınırı 36.891–36.922 ve 30.790–30.819. T2 için enlem 36.907'nin altında olmalıdır. Bu yaklaşık kontrol fiziksel kapı veya durak doğrulaması yapmaz. |
| vehicleClass, vehicle | van, sedan veya suv. Varsayılan van. Araç modeli en çok 40 karakter. |
| flight | İsteğe bağlı uçuş numarası. Güncel panoda aynı terminalde geçerli tek bir eşleşme gerekir. |
| travel, walk, buffer | Araç, yaya ve iniş payı süreleri. Dakika cinsinden tam sayı. Varsayılanlar 10, 4, 30. Aralıklar sırasıyla 1–180, 1–45, 0–180. |

API en fazla 4096 karakterlik JSON gövdesi kabul eder. Desteklenmeyen alanlar reddedilir. Aynı masa ve kodla farklı veri gönderilirse 409 döner. Hatalı satırlar için 422, geçersiz anahtar için 401, bulunamayan kayıt için 404, kapasite aşımında 429 döner. Hata yanıtındaki row kayıt numarası birden başlar.

## Durum eşitleme

Klinik onayı ve davet paylaşımı uygulamada yapılır. CRM güncellemeleri GET ile sorgular. Otomatik dış bildirim gönderilmez. Durum yanıtında GPS, şoför adı, araç plakası ve davet bağlantıları bulunmaz.

- status sırasıyla pending ve active olur. Klinik onaydan önce iptal ederse cancelled, başladıktan sonra kapatırsa closed, şoför tamamladığında completed, süre dolduğunda expired döner.
- driver sırasıyla assigned, accepted, driving, arrived ve met değerlerini alır. Görev reddedilince driver alanı declined olur. Transfer active kalır. Klinik yeni şoför atayınca driver yeniden assigned olur ve yeni bir kabul beklenir. externalId ile transferId korunur. Şoför değişikliği klinik ekranından yapılır. İlk isteği tekrarlamak eski şoförü geri getirmez. acceptedAt kabulün sunucu zamanıdır ve Unix milisaniyesi olarak döner. Kabul öncesinde null değerindedir.
- v0.9 ile yeni buluşmalarda driver alanı yalnız başarılı kod teyidinden sonra met olur. Açık transferde verifiedAt, teyidin Unix milisaniyesidir. Teyit öncesinde ve önceki sürümde kodsuz gerçekleşen buluşmalarda null döner. Kod API ve CSV durumlarına eklenmez. CRM tarafında teyit saatini saklamak istiyorsanız transfer kapanmadan önce okuyun.
- passenger aşamaları waiting, landed, passport, baggage, collected, walking ve arrived olarak bildirilir.
- Kapanış veya süre bitiminden sonra transferin ayrıntıları silinir. CRM eşleştirmesi, istek özeti ve son durum 24 saat daha saklanır. Son durum yanıtı yalnızca externalId, transferId ve status içerir. Bu süre dolduğunda kod tekrar yeni kayıt açabilir. CRM tarafında aynı seyahat için yeni kod üretmeyin.
