# Arrival Desk v1.4 adayı · Antalya Havalimanı

Klinik, yolcu ve şoför için örnek VIP karşılama uygulaması. Node 24 ile `npm ci`, ardından `npm start` çalıştırılır. Yerel adres http://127.0.0.1:8037. PORT ve HOST değiştirilebilir. Tarayıcı testleri için `npx playwright-core install chromium webkit` ardından `npm test` çalıştırılır.

## v1.4 · Onay ve yolcu haritası

Yolcunun haritası buluşma noktasına yakından açılır, yürüyeceği yönü ve yaklaşık mesafeyi gösterir. Çizgi kuş uçuşudur, bina içi yol tarifi değildir. Alttaki şoför satırı bütün rotayı açar.

Onay düğmesi klinik ekranının üstündedir. API ile gelen transferde davetleri CRM gönderdiği için bağlantı satırı görünmez. Elle veya CSV ile açılan transferde **Bağlantıları elle gönder** altında durur.

## v1.3 · Şoförün canlı konumu

Şoför konumunu paylaşınca klinik ve yolcu aracı Antalya haritasında ilerlerken görür. Kalan dakika ve kilometre, aracın bulunduğu yerden buluşma noktasına yol ağı üzerinden hesaplanır ve hareket önerisine de girer. Haritaya dokununca takip durur, yuvarlak düğme yeniden başlatır.

- Yollar Muratpaşa, Kepez, Konyaaltı, Aksu ve Döşemealtı ilçelerini kapsar. Dışarıdaki veya yola 600 metreden uzak bir araç için süre gösterilmez.
- Süreler yol türüne göre varsayılan ortalama hızlara dayanır. Canlı trafik yoktur. Şoför kendi süresini bildirirse beş dakika boyunca o geçerlidir.
- Hesap kendi sunucumuzda yapılır, konum dış bir harita servisine gönderilmez.
- Tarayıcı uygulaması telefon kilitliyken veya başka uygulama öndeyken konum gönderemez. Paylaşım sırasında ekran açık tutulur. Bağlantı kesilirse şoförün son yeri en çok on dakika gösterilir.
- Örnek şoförler gerçek yolları on kat hızlı sürer.

Veriyi yenilemek için `python3 roads.py yollar.json ilceler.json` çalıştırılır. Harita ve yol ağı © OpenStreetMap katkıcıları, ODbL 1.0.

## v1.2 · Klinik hesapları

Transfer planlamak ve izlemek için klinik hesabıyla giriş yapılır. Her hesabın kendi masası vardır ve başka kliniğin transferlerini göremez. Yolcu ve şoförler giriş yapmaz, davet bağlantısını açar.

Açık kayıt yoktur. Hesapları sunucuyu yöneten kişi ekler. Sunucu çalışırken kullanılabilir:

```bash
export DESK_DB=.state/arrival-desk.sqlite
node accounts.js add klinik "Örnek Klinik" .state/klinik-sifre.txt
node accounts.js reset klinik .state/yeni-sifre.txt
node accounts.js disable klinik
node accounts.js list
```

Dosya adı verilirse şifre ekrana yazılmaz, yalnız sahibinin okuyabildiği dosyaya konur. Klinik şifresini **masa adı → Şifre değiştir** yolundan değiştirir. Değişiklik diğer cihazları çıkarır. reset ve disable bütün cihazları çıkarır, disable CRM anahtarını da kapatır.

Şifreler scrypt özetiyle saklanır. Aynı ağdan 15 dakikada on, aynı hesaba elli hatalı denemeden sonra giriş durur. Bir klinik aynı anda en fazla 100 açık transfer tutabilir.

`GUEST_DEMO=1` girişsiz denemeye izin verir. `/sunum` sayfası örnek bir transferi klinik, hasta ve şoför ekranlarıyla açar. Uygulamadan ayrı bir tanıtım sayfasıdır. Misafirin transferleri yalnız kendi sekmesinde görünür, dört saat sonra silinir. Misafir masa açamaz, CRM kullanamaz ve aynı ağdan en fazla 24 açık transfer oluşturabilir. Sınıra gelince en eski örnekler kapanır. Klinikler sağ üstteki **Klinik girişi** ile hesabına geçer.

`OPEN_ACCESS=1` hesapsız kullanımı açar. Yalnız yerel geliştirme içindir, internete açık sunucuda kullanma. Aşağıdaki sürüm notlarında geçen **Yeni masa** seçeneği de yalnız bu modda görünür.

## v1.1 · CRM içinden canlı takip

CRM artık transferi onaylı başlatabilir, davet bağlantılarını alabilir, iptal edebilir ve gerçek uçuş saatini okuyabilir. Ayrıntı ve Cinedent örneği [CRM rehberinde](CRM.md). Bu özellikler v1.0 kayıtlarıyla uyumludur, veritabanı açılışta güncellenir.

Havalimanı sitesi bağlantıyı ara sıra sıfırlar. Pano okuması bir kez daha denenir, yine olmazsa son okunan pano en çok on dakika kullanılır.

## v1.0 · Saha denemesi

Sürüm, gerçek telefon denemesi tamamlanana kadar aday olarak kalır. Tarayıcı testleri telefonun GPS'ini, izin pencerelerini ve ekran kilidini denemez.

İki telefon ve klinik için bir bilgisayar gerekir. Hepsi uygulamanın HTTPS adresine erişebilmelidir. Tercihen telefonlardan biri iPhone, diğeri Android olsun.

1. Bilgisayarda klinik masası aç, haritadan bir nokta seç, şoför ve plaka yaz, **T2 demosu** kullanmadan karşılama oluşturup onayla. Demo gerçek GPS kabul etmez.
2. Yolcu bağlantısını birinci, şoför bağlantısını ikinci telefonda aç. İkisinde de konumu paylaş ve izin ver. İki konum üç ekranda da görünmeli.
3. Şoför telefonunun ekranını iki dakika kilitle. Konum bir dakika sonra kaybolmalı, ekran açılınca kendiliğinden geri gelmeli.
4. Bina içine gir veya konum servisini kısa süre kapat. Paylaşım kapanmamalı, **Konum aranıyor** yazmalı.
5. Şoför parmakla kaydırarak görevi kabul etsin, yola çıksın ve noktaya vardığını bildirsin. Sayfa kaydırma ile düğme kaydırma karışmamalı.
6. Şoför kodu girsin. Klavye açıkken doğrulama düğmesi görünmeli. Teyitten sonra telefonlardaki konum simgesi sönmeli.

`DESK_LOGIN=... DESK_PASSWORD=... node tests/iphone.js https://adres` aynı akışı çalışan sunucuda iPhone boyutunda iki WebKit oturumuyla dener ve kendi transferini kapatır. Kaydırmayı fareyle yapar, bu nedenle parmak denemesinin yerini tutmaz. WebKit için `npx playwright-core install webkit` gerekir.

### HTTPS

Telefonlar konumu yalnızca HTTPS üzerinden verir. Uygulama 127.0.0.1 üzerinde kalır, HTTPS'i aynı makinedeki vekil sunucu sağlar. Tailscale ile yalnız özel ağa açmak için:

```bash
TRUST_PROXY=1 npm start
tailscale serve --bg --https=10443 http://127.0.0.1:8037
```

`TRUST_PROXY=1`, istemci adresini ve HTTPS bilgisini yalnız aynı makineden gelen vekil başlıklarından okur. Vekil sunucu X-Forwarded-For ve X-Forwarded-Proto başlıklarını kendisi yazmalıdır. Eski HTTP adresi için `PUBLIC_URL=https://adres HOST=eski-ip node redirect.js` ziyaretçileri davet bağlantılarıyla birlikte yeni adrese gönderir.

## v0.9 · Buluşma kodu

1. **T2 demosu** ile karşılamayı onayla. Yolcu ve şoför bağlantılarını ayrı sekmelerde aç. Şoför ekranında görevi kabul et, yola çık ve noktaya geldiğini bildir.
2. Yolcunun sayfasında dört haneli bir kod görünür. Yolcu plakayı kontrol eder ve yalnız yüz yüze buluştuğunda kodu şoföre gösterir. Şoför **Kodu gir** düğmesini kaydırır, dört rakamı girer ve **Buluşmayı doğrula** düğmesine basar. Klavyeyle aynı pencereyi açmak için düğmeye odaklanıp Enter kullan.
3. Kod eşleşince konumlar sunucudan silinir. Yeni konum bildirimleri kabul edilmez. Açık ekranlar güncellenince konum takibini durdurur. Klinik teyit saatini ve bildirilmiş varışları görür. Yolcu varış bildirmemişse onun adına zaman üretilmez. Teyit geri alınamaz. Transferi tamamlamak ayrı bir adımdır.
4. Kod on dakika geçerlidir. Süre dolunca açık yolcu sayfası bir sonraki kontrolde yenisini alır. Beş hatalı denemeden sonra bir dakika beklemek gerekir. Şoför varışını geri alırsa eski kod geçersiz olur. Kodlar bellekte tutulur. Sunucu yeniden başlar ve transfer kayıtlıysa yolcu sayfasını yenile.

Kod yalnızca yolcu davetiyle açılan ekranda gösterilir. Davet bağlantısına erişen herkes bu ekranı açabilir. Buluşma kodu kimlik veya fiziksel teslim kanıtı sağlamaz. Telefon ya da bağlantı sorunu varsa klinikle iletişime geçin. Kliniğin transferi doğrudan kapatması kod teyidi sayılmaz.

## v0.8 · Şoför değişikliği

1. **T2 demosu** ile bir transfer açıp karşılamayı onayla. Yolcu ve şoför davetlerini ayrı sekmelerde aç. Yolcu bir aşama bildirsin.
2. Şoför görevi henüz kabul etmediyse **Görevi reddet** seçeneğini kullanıp onaylayabilir. Eski davet kapanır. Klinik takip ekranında transfer öncelikli görünür. Yolcu kendi ekranından aşama ve süre bildirmeye devam edebilir. Araç atanıncaya kadar buluşma tahmini durur. Klinik, varsa yolcunun varış saatini görür.
3. Klinikte **Yeni şoför ata** ile şoförü, plakayı, araç sınıfını ve yol süresini gir. **Şoförü ata** düğmesi yeni bir davet oluşturur. Bağlantıyı kopyala veya WhatsApp ile paylaş. Yeni şoför daveti açıp kaydırarak görevi kabul eder. Yolcu aynı bağlantıda yeni plakayı görür.
4. Klinik, henüz onay bekleyen veya şoförü yola çıkmamış transferde **Şoförü değiştir** seçeneğini de kullanabilir. Önceki şoför görevi kabul etmişse değişikliği kendisine ilet. Önceki kabul, konum, iletişim bilgisi ve süre tahmini yeni şoföre aktarılmaz. Uçuş, buluşma noktası, yolcu aşaması ve CRM kodu korunur.

Her değişiklikte eski şoför bağlantısının sunucu erişimi kesilir. Açık ekran bir sonraki kontrolde kapanır. Çevrimdışı bir cihaz daha önce aldığı bilgileri gösterebilir. Uygulama otomatik mesaj göndermez. Aynı anda iki cihaz atama yaparsa ilk kaydedilen işlem geçerli olur. İkinci cihaz güncel durumu kontrol etmelidir.

## v0.7 · CRM ve şoför onayı

Klinik masası açtıktan sonra masa adına basıp **CRM bağlantısı** seçeneğini kullan. [CSV şablonu](ornek-transfer.csv), [bağlantı rehberi](CRM.md) ve [OpenAPI dosyası](public/openapi.json) projede yer alır. CRM üzerinden gelen kayıtlar klinik onayını bekler. Durum sorgusu ve tekrar kontrolü için kimlik, içerik özeti ve son durum kapanıştan sonraki 24 saat boyunca tutulur.

Klinik onayından sonra şoför beyaz oku sağa kaydırarak görevi kabul eder. Yola çıkış, noktaya varış, buluşma ve tamamlama ayrı kaydırmalardır. Son aşamada kapatma teyidi istenir. Klavye ve ekran okuyucu kullanıcıları düğmeyi etkinleştirip işlemi ayrıca onaylayabilir. Yolcunun durum bildirme akışı değişmez.

## v0.6 · Klinik masası

**Klinik masası → Yeni masa** ile bu tarayıcıya bağlı bir masa aç. Açık örnekleri taşımak için önce **Takip demosu** düğmesini kullanabilirsin. Masa oluşturulurken bu sekmedeki açık transferler masaya geçer. Bu aktarımla eski klinik bağlantıları iptal olur. Yolcu ve şoför davetleri çalışmaya devam eder. Yeni transferler bağlı olduğun masaya eklenir.

- Masanın adına basıp **Cihaz bağla** seç. Diğer cihazda aynı sunucuda **Klinik masası → Kodla katıl** bölümüne 12 karakterli kodu yaz. Yalnızca son kod geçerlidir. Kod tek kullanımlıktır ve beş dakika içinde sona erer.
- Bir masaya ana cihaz dahil altı tarayıcı bağlanabilir. Hepsi masadaki transferleri yönetir. Yeni kod üretme ve diğer cihazların tümünü ayırma yetkisi ana cihazdadır. Ayrılan cihazda açık sayfa sonraki kontrolde kapanır. Ayrı paylaşılmış yolcu ve şoför bağlantıları geçerli kalır.
- Klinik hesabıyla girilen masa oturumlar bitse de kalır, yeniden giriş yapmak yeterlidir. Aşağıdaki kısıtlar hesapsız masalar içindir.
- Oturum tarayıcı çerezine bağlıdır. Masa haftada en az bir kez açılırsa uzar, yedi gün açılmazsa sona erer. Masa adı giriş bilgisi değildir. Ana cihazdan çıkarsan veya çerezi kaybedersen yönetici yetkisi geri alınamaz. Diğer cihazların erişimi ayrıca kaldırılmadıysa kendi sürelerinin sonuna kadar devam eder. Son cihazın erişimi biterse masayı geri yükleme seçeneği yoktur.
- Masa kayıtları Node 24 ile gelen SQLite üzerinde tutulur. Her sunucu işlemi ayrı veritabanı kullanır. Varsayılan konum `.state/<host>-<port>.sqlite`, özel yol için `DESK_DB` kullanılır. Aynı dosyayı birden fazla sunucuya bağlama. Vekil sunucu ayarı için [HTTPS](#https) bölümüne bak.
- Açık işlerin planı, buluşma noktası, role özel davet anahtarları, form bilgileri ve durum bildirimleri diskte tutulur. Canlı GPS ölçümleri bellekte kalır. Demo konumları kurmacadır. Kapanan işler veritabanından silinir. Süresi biten kayıtlar sunucu açıkken veya bir sonraki açılışta temizlenir. Veritabanı uygulama düzeyinde şifrelenmiyor. Gerçek hasta bilgileri girmeyin.

## v0.5 · Klinik transfer takibi

Boş bir klinik sekmesinde **Takip demosu** üç örnek oluşturur. İlk yolcu dört dakika önce noktaya geldiğini bildirmiştir. İkinci şoförün planlanan çıkışına iki dakika kalmıştır. Üçüncü transfer onay bekler. Bir satırı açıp ilgili rol bağlantılarıyla aşamaları değiştir. Klinik ekranındaki **Transferler** bağlantısı listeye döner.

- Klinik ana sayfası açık ve görünürken bağlı masanın açık işleri veya masa yoksa aynı sekmenin son 24 transferi altı saniyede bir tek istekle kontrol edilir. Kapalı ve süresi dolan işler görünmez. Sunucudan konum, telefon, not ya da davet anahtarı alınmadan her satır için klinik erişimi denetlenir. Klinik bağlantısını paylaşma.
- Öncelikli filtrede hareket zamanı gelen veya üç dakika içinde çıkması gereken araçlar, teyit gerektiren işler, bekleyenler ve beş dakika ya da üzeri bekleme tahminleri yer alır. Onay filtresi henüz onaylanmamış işleri gösterir. Uçuş sorunu olan bir kayıt her iki filtrede bulunabilir. Demo işleri normal işlerden sonra görünür.
- Buluşma saati tahminidir. Geçen bekleme süresi, ilk varış bildiriminden itibaren tam dakika olarak sayılır. Tahmini bekleme yaklaşık işareti taşır. Takip ekranının son kontrol saati havalimanı kaynağının yenileme saati değildir.
- Arka plan bildirimi yoktur. Bu bir pilot uygulamadır.

## Araç seçimi

Klinik VIP Van, First Class veya Business SUV seçer. Fotoğraflar temsilidir. Araç sınıfı, model ve plaka onay sonrasında yolcu ve şoför ekranlarında görünür. Gerçek araç envanteri veya müsaitlik kontrolü yoktur.

## Sunum

1. Klinik ekranında **T2 demosu** düğmesini kullan. Yolcu ve şoför bağlantılarını ayrı sekmelerde aç.
2. Klinik ekranında karşılamayı onayla. Yolcu ekranı İngilizce açılır. Yolcu İngilizce, Almanca, Rusça, İsveççe, Norveççe, Danca ve Türkçe arasından seçim yapabilir. Standart tarif çevrilir, klinik notu yazıldığı dilde görünür. Klinik uçuş terminalini kontrol ederek T2 veya T1 seçer. Terminal alanı kontrolü yaklaşık bir enlem ayrımıdır, kapı doğrulaması yapmaz.
3. Yolcu ekranında **I’m at the pickup point** düğmesine bas. Şoförde ve klinikte varışı izle. Klinik ekranından transferi bitir.

Demo konumları kurmacadır. Örnek nokta resmî VIP durağı değildir. Gerçek oturum için klinik, sahada teyit ettiği noktayı seçip şoför adı, plaka ve buluşma tarifini girmelidir. Yalnız Antalya Havalimanı haritası sunulur. Mesafeler kuş uçuşudur. Uygulama yaya rotası çizmez.

## Sınırlar

Pilot gerçek hasta verileri için hazırlanmadı. Yolcu ve şoför davetleri ile masaya alınmamış klinik bağlantıları taşıyana rol yetkisi verir. Klinik adresini paylaşma. Yeni transferi yalnız giriş yapmış klinik oluşturabilir. Hesabı açan kişi kliniği kendisi doğrulamalıdır. Konum için HTTPS veya localhost, açık sayfa ve kullanıcının izni gerekir. Ekranlar yaklaşık 2,2 saniyede yenilenir. Yalnız son konum bellekte tutulur. Yolcununki 60 saniye, yoldaki şoförünki on dakika güncellenmezse silinir. Transfer kapandığında bilgiler silinir. Transferin süresi oluşturma veya takip edilen iniş saatinden hangisi daha geçse ondan dört saat sonra biter. Masa olmadan açılan transferler ayrıca sunucu yeniden başlayınca kaybolur.

Harita © [OpenStreetMap katkıcıları](https://www.openstreetmap.org/copyright), ODbL 1.0. [Bölgesel veri](https://api.openstreetmap.org/api/0.6/map.json?bbox=30.790,36.891,30.819,36.922) ile `python3 airport.py < ayt.json` çalıştırılarak sadeleştirilmiş yerel geometri üretildi.

## v0.2 operasyon akışı

- [AYT dış hatlar geliş panosu](https://www.antalya-airport.aero/passengers-visitors/flight-info/international-arrivals) sunucuda talep üzerine iki dakika önbelleğe alınır. Yayındaki pencere sınırlıdır. Kod ve planlanan tarih/saat eşleşmesi kaybolursa öneri durur. Son görülen saat ekranda kalabilir. İptal ve terminal uyuşmazlığı durumunda tarifi kullanma. Uçuş ve izinli karşılama yerini sahada teyit et.
- Karşılama saati, güncel iniş tahminine kliniğin girdiği hazırlık süresi eklenerek bulunur. Yol süresi çıkarılarak şoför için öneri hesaplanır. Saatler Antalya saatidir. Bu ilk planı v0.3 aşama bildirimleriyle günceller. Canlı trafik kullanılmaz. Demo uçuşu kurgusaldır.
- Yolcu iniş, pasaport, bagaj bekleme, bagajı alma, çıkış ve varış aşamalarını bildirir. Şoför görev kabulü, yola çıkış, noktaya varış, kodla buluşma teyidi ve tamamlama adımlarını kullanır. Son adım transferi kapatır. Varış farkı bildirim zamanları arasındaki farktır. GPS yakın ibaresi, bildirim sırasında en çok 20 saniyelik, en fazla 30 m belirsizliği olan konumun tahmini mesafe ve belirsizlik toplamı 60 m içindeyse gösterilir. Kimlik ya da teslim kanıtı değildir.
- Masa kullanmıyorsan aynı sekmedeki son 24 transferin erişim anahtarları sessionStorage içinde tutulur. Panelde yalnız açık transferler listelenir. Klinik bağlantısını paylaşma. WhatsApp düğmesi yalnız ilgili rolün davetini paylaşmaya hazırlar. Gönderim kullanıcıya aittir. Telefon alanına uluslararası kodla, paylaşım izni alınan sürücü numarası girilmelidir.

## v0.3 · Hareket zamanlaması

Klinik ilk planda uçak inişinden çıkışa kadar ayırdığı süreyi, araç yolunu ve terminalden buluşma noktasına yürüyüş süresini girer. Uçuş seçilmemişse ilk yolcu bildirimi beklenir. İptal, terminal uyuşmazlığı veya takip edilen uçuşun panodan kaybolması öneriyi durdurur.

Yolcunun bildirdiği kalan süre bir sonraki aşamaya kadar önceliklidir. Şoför harekete geçmeden önce toplam yol süresini, yola çıktıktan sonra kalan yol süresini günceller. Otomatik düğmesi elle verilen süreyi siler. Cihazların saat farkını önlemek için sunucu bildirim zamanını kullanır.

İlk pilot varsayımında yolcu iniş bildirince hazırlık payının tamamı, pasaportta %70’i, bagaj beklerken %40’ı kalır. Bu üç aşama için alt sınır yürüyüş süresi artı iki dakikadır. Yolcu bagajını alınca yürüyüşe iki dakika eklenir. Çıkışa yürümeye başladığında yalnız yürüyüş süresi kalır. Bu değerler saha verisiyle kalibre edilmedi.

Önerilen hareket saati yolcunun beklenen varışından yol süresi çıkarılarak bulunur. Üç dakika kala hazırlık uyarısı verilir. Şoför yola çıktıysa ikinci bir hareket çağrısı üretilmez. Son tahmin iki dakikadan fazla aşılırsa ekran teyit ister. Tahmini bekleme, öneriye uyulması durumunda iki varış zamanı arasındaki farktır. Her iki kişi de geldiğini bildirdikten sonra klinik bildirim zamanlarının farkını görür. Bildirimler açık sayfada yenilenir, arka planda bildirim gönderilmez.

Demo için T2 örneğini onayla. Yolcu ekranında 20, şoförde 15 dakika seç. Beş dakikalık bekleme önerisi çıkar. Yolcu 5 dakikaya geçtiğinde şoför ekranında hareket zamanı ve yolcu için yaklaşık 10 dakika bekleme görünür.
