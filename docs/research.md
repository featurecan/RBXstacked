# RBXstacked Teknik Araştırma Raporu

Bu belge beş araştırma maddesi için uygulanabilirlik, kesin API/uç noktalar, Roblox Kullanım Şartları (ToS) dahil riskler, geliştirme eforu ve öneriyi özetler. Her iddia `[doğrulandı: kaynak]` veya `[doğrulanmadı: neden]` etiketiyle işaretlenmiştir.

---

## 1. Oyun Sunucusunun Bölgesini Gösterme

- **Yapılabilir mi?**
  - Evet, ancak liste başına otomatik toplu sorgu yerine yalnızca kullanıcı tetiklemeli ("Bölgeyi göster" tıklaması) veya çok düşük hızda önbellekli sorgu ile yapılabilir `[doğrulandı: https://github.com/recanman/RobloxServerGrabber]`.
  - Herkese açık sunucu listesi uç noktası (`GET https://games.roblox.com/v1/games/{placeId}/servers/Public`) yalnızca `id`, `maxPlayers`, `playing`, `playerTokens`, `players`, `fps` ve `ping` alanlarını döndürür; bölge, IP veya veri merkezi kimliği döndürmez `[doğrulandı: js/serverlist.js:77-84]` `[doğrulandı: js/serverlist.js:158-166]` `[doğrulandı: https://games.roblox.com/docs]`.

- **Nasıl? (Kesin uç noktalar / API'ler)**
  1. Sunucu `id` (`jobId`) değeri mevcut `GET https://games.roblox.com/v1/games/{placeId}/servers/Public?sortOrder={Asc|Desc}&excludeFullGames=false&limit=100` yanıtından alınır `[doğrulandı: js/serverlist.js:78]`.
  2. Oturum çerezi (`credentials: "include"`) ve CSRF başlığı ile `POST https://gamejoin.roblox.com/v1/join-game-instance` uç noktasına `{ placeId: Number(placeId), isTeleport: false, gameId: jobId, gameJoinAttemptId: crypto.randomUUID() }` gövdesi gönderilir `[doğrulandı: https://github.com/recanman/RobloxServerGrabber]`.
  3. Bu uç nokta standart tarayıcı `User-Agent` başlığında `joinScript` alanını boş döndürebilir veya reddedebilir; `User-Agent: Roblox/WinInet` (veya güncel Roblox istemci başlığı) gerektiğinde tarayıcı `fetch` API'si `User-Agent` değiştirmeye izin vermediğinden `manifest.json` içine `declarativeNetRequestWithHostAccess` izni ve yalnızca `https://gamejoin.roblox.com/v1/join-game-instance` (`xmlhttprequest`) isteklerine uygulanan bir `modifyHeaders` kuralı eklenmelidir `[doğrulandı: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/declarativeNetRequest]`. Güncel Roblox oturumunda `Roblox/WinInet` başlığının hâlâ tek başına yeterli olup olmadığı canlı istek atılmadığı için test edilmemiştir `[doğrulanmadı: canlı kimlik doğrulamalı istek atılmadı]`.
  4. Yanıttaki `joinScript.DataCenterId` (sayısal Roblox veri merkezi kimliği) veya `joinScript.UdmuxEndpoints[0].Address` / `joinScript.MachineAddress` (sunucu IP'si) okunur `[doğrulandı: https://github.com/recanman/RobloxServerGrabber]`.
  5. Üçüncü taraf IP servislerine (`ipinfo.io` vb.) istek atmak kullanıcı IP'sini dış servise ifşa edeceği ve proje kurallarına/gizlilik politikasına aykırı olacağı için (`PRIVACY.tr.md`), eklenti içinde gömülü statik bir `DataCenterId -> şehir/ülke` ve Roblox ASN (`128.116.0.0/17` vb.) CIDR tablosu ile tamamen çevrimdışı eşleştirme yapılmalıdır `[doğrulandı: PRIVACY.tr.md:7]` `[doğrulandı: PRIVACY.tr.md:26]`.

- **Riskler (Roblox ToS dahil)**
  - **Roblox ToS ve Otomasyon:** Roblox Kullanım Şartları yetkisiz kazımayı (scraping) ve iç API'lerin amacı dışında otomatik toplu kullanımını yasaklar `[doğrulandı: https://en.help.roblox.com/hc/articles/115004647846-Roblox-Terms-of-Use]`.
  - **Sıkı İstek Sınırı (HTTP 429 / Hata 312):** `join-game-instance` gerçek bir oyun oturumu bileti (`ClientTicket`) üreten ağır bir eşleştirme uç noktasıdır; sayfadaki 10 sunucu için otomatik çağrılması hızla HTTP 429 döndürür ve kullanıcının gerçek "Join" butonuna bastığında kısa süreliğine oyuna girememesine yol açabilir `[doğrulandı: https://github.com/recanman/RobloxServerGrabber]`. Mevcut kod bile salt `servers/Public` uç noktasında sık 429 alındığını belirtmektedir `[doğrulandı: js/serverlist.js:50]`.
  - **Bakım ve İzin Maliyeti:** Yeni `declarativeNetRequestWithHostAccess` izni mağaza incelemesinde ek gerekçe gerektirir ve Roblox yeni veri merkezi ekledikçe statik `DataCenterId` haritası güncellenmelidir `[doğrulandı: manifest.json:7-14]` `[doğrulandı: TODO-2.md:15]`.

- **Efor**
  - Orta (2-3 gün): Statik `DataCenterId`/CIDR veri tablosunun derlenmesi, DNR kuralı, `js/serverlist.js` içinde satır bazlı isteğe bağlı ("Bölge") sorgu + `sessionStorage` önbelleği ve çeviriler.

- **Öneri**
  - **Tüm satırlar için otomatik sorgu yapılmamalı.** Özelliğe gerçekten ihtiyaç varsa yalnızca satır başına kullanıcı tıklamasıyla ("Bölgeyi gör") tekil sorgu + yerel statik `DataCenterId` tablosu kullanılmalı; aksi halde 429/oyuna katılamama riski nedeniyle şimdilik ertelenmelidir.

---

## 2. En Eski / En Yeni Sunucuyu Tahmin Etme

- **Yapılabilir mi?**
  - **Kesin yaş/süre olarak hayır; kaba sezgisel (heuristic) tahmin olarak kısmen evet** `[doğrulandı: js/serverlist.js:77-85]`.
  - Sunucusuz (backend'siz) bir tarayıcı eklentisinin bir Roblox sunucusunun gerçek açılış zamanını (`uptime`) öğrenmesini sağlayan hiçbir resmi istemci API'si yoktur `[doğrulandı: PRIVACY.tr.md:7]` `[doğrulandı: TODO.md:49]`.

- **Nasıl? (Kesin uç noktalar / API'ler)**
  1. **Mevcut API alanlarının sınırı:** `GET https://games.roblox.com/v1/games/{placeId}/servers/Public` yanıtında `created` veya `uptime` alanı yoktur ve `id` (`JobId`) rastgele UUIDv4 formatındadır (içinde zaman damgası barındırmaz) `[doğrulandı: js/serverlist.js:78-83]` `[doğrulandı: js/serverlist.js:328]`. Resmi "Server History" zaman verileri yalnızca oyunun kendi geliştiricisine Creator Hub üzerinden açıktır `[doğrulandı: https://create.roblox.com/docs]`.
  2. **Sürüm karşılaştırma yöntemi (`PlaceVersion`):** Kullanıcı tıklamasıyla `POST https://gamejoin.roblox.com/v1/join-game-instance` çağrılırsa yanıttaki `joinScript.PlaceVersion` alanı okunabilir; güncel sunuculardan daha düşük `PlaceVersion` değerine sahip sunucuların oyun güncellemesinden önce açılmış "eski sunucu" olduğu kesin olarak anlaşılır `[doğrulandı: https://github.com/recanman/RobloxServerGrabber]`. Ancak güncelleme almamış oyunlarda tüm sunucular aynı `PlaceVersion` değerini taşır, dolayısıyla kendi aralarında yaş sıralaması vermez `[doğrulanmadı: canlı oyun örneklerinde dağılım ölçülmedi]`.
  3. **Sıralama ve doluluk sezgiseli:** `GET https://games.roblox.com/v1/games/{placeId}/servers/Public?sortOrder=Asc&limit=100` en az oyunculu sunucuları getirir `[doğrulandı: js/serverlist.js:54]` `[doğrulandı: js/serverlist.js:78]`. Roblox yeni oyuncuları öncelikle dolmakta olan sunuculara yönlendirdiği için 1-2 oyunculu veya listenin en son sayfalarındaki düşük FPS/boşalmış sunucular çoğunlukla ya yeni açılmış ya da kapanmak üzere olan eski sunuculardır; fakat API ikisini ayırt edecek veri vermez `[doğrulanmadı: Roblox iç eşleştirme sıralama algoritması kapalı kaynak]`.
  4. **Yerel ilk-görülme (`firstSeen`) kaydı:** Eklenti `sessionStorage` veya `chrome.storage.local` içinde `{ [jobId]: firstSeenTimestamp }` tutabilir; yalnızca kullanıcı sayfayı açık tuttuğu / tekrar ziyaret ettiği sürece "en az X dakikadır açık" bilgisi verebilir, ilk açılışta tüm sunucular aynı anda görülmüş olur `[doğrulandı: js/serverlist.js:81-83]`.

- **Riskler (Roblox ToS dahil)**
  - RoPro benzeri eklentilerin yaptığı gibi sunucu yaşını merkezi bir sunucuda sürekli tarayıp kaydetmek hem harici sunucu gerektirir hem de Roblox ToS'taki otomatik veri kazıma yasağına ve projenin "üçüncü tarafa veri gönderilmez / sunucusuz" ilkesine ters düşer `[doğrulandı: https://en.help.roblox.com/hc/articles/115004647846-Roblox-Terms-of-Use]` `[doğrulandı: PRIVACY.tr.md:7]`.
  - `PlaceVersion` okumak için tüm sunuculara `join-game-instance` atmak Madde 1'deki aynı HTTP 429 ve oturum kilidi riskini doğurur `[doğrulandı: js/serverlist.js:50]`.
  - Yanlış tahmin edilen sunucuya "En eski" etiketi basmak kullanıcı güvenini zedeler.

- **Efor**
  - Yerel `firstSeen` veya kaba sezgisel sıralama: Düşük (0.5 gün).
  - Gerçek yaş takibi: Sunucusuz mimaride imkânsız.

- **Öneri**
  - **Yapılmamalı (`TODO.md:49` kapatılmalı veya kapsam dışı bırakılmalı).** Sunucusuz mimaride güvenilir "en eski / en yeni sunucu" verisi üretilemez; yanıltıcı etiket göstermek yerine mevcut `Most full` / `Most empty` / `Lowest ping` / `Highest FPS` sıralamaları korunmalıdır `[doğrulandı: js/serverlist.js:255-258]`.

---

## 3. Avatar Editöründe Kayıt Sonrası Sayfa Yenilemeden Durum Tazeleme

- **Yapılabilir mi?**
  - **Kısmen yapılabilir, ancak kırılgan (React iç yapısına bağımlı) ve resmi bir API'si yok** `[doğrulandı: content.js:11-30]` `[doğrulandı: content.js:172-176]`.
  - Şu an `js/avatartools.js` (ISOLATED dünya) kayıt sonrası `location.reload()` çağırmakta `[doğrulandı: js/avatartools.js:97]`, `js/outfits.js` ise kombin giydikten 1.2 sn sonra `location.reload()` yapmaktadır `[doğrulandı: js/outfits.js:117]`. Bunun nedeni `js/avatartools.js:2` satırında açıklandığı üzere Roblox'un React editörünün bellekteki eski durumu koruyup sonraki tıklamada yeni kayıtların üzerine yazma riskidir `[doğrulandı: js/avatartools.js:2]`.

- **Nasıl? (Kesin uç noktalar / API'ler)**
  - **Mevcut durum (`content.js`):** `content.js` zaten `world: "MAIN"` içinde çalışmakta `[doğrulandı: manifest.json:72-84]`, `.redraw-avatar` elemanından `__reactFiber$` ağacının köküne çıkıp `memoizedProps.openAdvancedAccessories` fonksiyonunu bulmakta `[doğrulandı: content.js:11-30]`, `PATCH https://avatar.roblox.com/v4/avatar` sonrasında ise yalnızca `.redraw-avatar` içindeki "Redraw" bağlantısına `.click()` göndermekte ve kartlardaki yeşil tik işaretini manuel DOM manipülasyonuyla (`markCard`) güncellemektedir `[doğrulandı: content.js:84-88]` `[doğrulandı: content.js:106-116]`. `.redraw-avatar` tıklaması yalnızca 3D/2D önizleme görselini (`POST https://avatar.roblox.com/v1/avatar/redraw-thumbnail`) yeniler; editörün bellekteki giyilen item listesi, boyut (`scales`) ve ten rengi (`bodyColor3s`) React/store durumunu yenilemez `[doğrulandı: js/avatartools.js:2]` `[doğrulanmadı: Roblox avatar React bundle iç store aksiyon adları canlı sayfada incelenmedi]`.
  - **Olası 3 teknik yol:**
    1. **React Fiber / Redux Store üzerinden yeniden yükleme aksiyonunu tetikleme (MAIN dünya):** `js/avatartools.js` ve `js/outfits.js` kayıt bitince `window.dispatchEvent(new CustomEvent("rbxs-avatar-saved"))` atar; `content.js` (MAIN dünya) `findOpenFn` ile aynı Fiber kök taramasını kullanarak avatar kök bileşenindeki `memoizedProps` / `memoizedState` (hooks kuyruğu veya Redux `store.dispatch`) içinden avatar verisini yeniden çeken fonksiyonu (`fetchAvatar` / `loadAvatar` vb.) çağırır ve kendi panel önbelleği `dataP = null` sıfırlanır `[doğrulandı: content.js:16-30]` `[doğrulandı: js/avatartools.js:246-253]`. Kesin prop/aksiyon adı Roblox'un küçültülmüş (minified) üretim paketinde doğrulama gerektirir `[doğrulanmadı: canlı `/my/avatar` Fiber ağacındaki prop adları incelenmedi]`.
    2. **Ağ katmanında (MAIN `window.fetch` / `XMLHttpRequest` sarmalayıcı) durum senkronizasyonu:** Açık kaynaklı `anjun206/roblox-accessory-stacker` ve `nrmu9/ReBTRoblox` yaklaşımlarında olduğu gibi, Roblox editörünün gönderdiği `PATCH https://avatar.roblox.com/v4/avatar` veya `POST https://avatar.roblox.com/v2/avatar/set-wearing-assets` istekleri MAIN dünyada yakalanıp güncel sunucu durumu (`GET https://avatar.roblox.com/v2/avatar/avatar`) ile birleştirilir ve `.redraw-avatar` tetiklenir `[doğrulandı: https://github.com/anjun206/roblox-accessory-stacker]` `[doğrulandı: https://github.com/nrmu9/ReBTRoblox]`. Bu yöntem eski verinin üzerine yazılmasını önler ancak Roblox'un kendi sekmelerindeki seçili kart/kaydırıcı görünümünü güncellemez `[doğrulandı: https://github.com/anjun206/roblox-accessory-stacker]`.
    3. **Sekme içi SPA yönlendirmesi tetikleme:** React Router kullanılıyorsa geçmişi bozmadan rotayı yeniden bağlama (`popstate`), ancak `/my/avatar` sayfasında tam sayfa kabuğu dışında kazancı düşüktür `[doğrulanmadı: `/my/avatar` yönlendirici tipi doğrulanmadı]`.

- **Riskler (Roblox ToS dahil)**
  - **Roblox ToS:** Kullanıcının kendi avatarını resmi web uç noktalarıyla (`avatar.roblox.com/v1|v2|v4`) düzenlemesi ToS açısından düşük risklidir (otomatik alım/ticaret içermez) `[doğrulandı: js/avatartools.js:87]` `[doğrulandı: js/avatartools.js:154]` `[doğrulandı: js/avatartools.js:240]`.
  - **Yüksek Kırılganlık ve Sessiz Veri Ezme Riski:** Roblox React sürümünü veya prop isimlerini değiştirdiğinde (kodda zaten bu yüzden 10. saniye uyarısı bulunuyor `[doğrulandı: content.js:172-176]`), tazeleme sessizce başarısız olursa Roblox'un kendi editörü bayat state ile kullanıcının yeni kaydettiği aksesuar ince ayarlarını (`meta`), boyutu veya ten rengini ezebilir `[doğrulandı: js/avatartools.js:2]`.

- **Efor**
  - Orta-Yüksek (2-3 gün): Canlı `/my/avatar` sayfasında Fiber ağacının incelenmesi, ISOLATED -> MAIN olay köprüsü, başarısızlık halinde güvenli geri dönüş (`fallback: location.reload()`).

- **Öneri**
  - **Varsayılan güvenli davranış olarak `location.reload()` korunmalı veya yalnızca doğrulanmış Fiber yenileme fonksiyonu bulunduğunda yenilemesiz yola geçilip bulunamazsa otomatik `location.reload()` geri dönüşü çalıştırılmalıdır.** Veri kaybı (ince ayarların sıfırlanması) 1 saniyelik sayfa yenilemesinden daha kötü bir kullanıcı deneyimidir `[doğrulandı: js/avatartools.js:2]`.

---

## 4. Kullanıcının Özel Sunucularını ve Favori Oyunlarını Listeleme + Tek Tıkla Katılma

- **Yapılabilir mi?**
  - **Favori oyunlar:** Evet, tamamen yapılabilir ve mevcut mimariyle doğrudan uyumludur `[doğrulandı: https://games.roblox.com/docs]` `[doğrulandı: js/achievements.js:78]`.
  - **Özel sunucular (Private / VIP Servers):**
    - **Oyun sayfası bazında (`placeId` biliniyorken):** Evet, kullanıcının o oyunda sahip olduğu veya erişebildiği (arkadaş/grup) özel sunucular listelenip tek tıkla girilebilir `[doğrulandı: https://games.roblox.com/docs]` `[doğrulandı: js/serverlist.js:115-130]`.
    - **Tüm oyunlardaki özel sunucuları tek listede toplama (Popup / genel liste):** Kısıtlıdır; Roblox'un envanter sayfasında kullandığı iç VIP sunucu listeleme uç noktaları zaman içinde değişmiş/kısıtlanmış olduğundan canlı oturumda doğrulanmadan güvenilir kabul edilmemelidir `[doğrulanmadı: genel özel sunucu envanter uç noktası canlı oturumda doğrulanmadı]`.

- **Nasıl? (Kesin uç noktalar / API'ler)**
  - **A. Favori Oyunları Listeleme ve Tek Tıkla Katılma**
    1. Kullanıcı kimliği mevcut `rbxMyId()` (`meta[name='user-data']` veya `GET https://users.roblox.com/v1/users/authenticated`) ile alınır `[doğrulandı: js/common.js:121-125]`.
    2. Favori oyunlar `GET https://games.roblox.com/v2/users/{userId}/favorite/games?accessFilter=2&limit=50&sortOrder=Desc` (veya `accessFilter=Public`) uç noktasından çekilir `[doğrulandı: https://games.roblox.com/docs]`; yanıt `data[]` içinde `{ id (universeId), name, rootPlace: { id (placeId) } }` döndürür (aynı `v2/users/{id}/games` şeması projede zaten kullanılmaktadır) `[doğrulandı: js/achievements.js:78]`. Oyun ikonları mevcut `rbxThumbs("Game", universeIds, "50x50")` yardımcısıyla alınır `[doğrulandı: js/common.js:203-211]`.
    3. Tek tıkla katılma (herhangi bir uygun genel sunucuya):
       - Açık bir `roblox.com` sekmesinden (`Ctrl+K` `js/quick.js` veya sayfa içi panel): `background.js`'deki `rbxs-join` mesaj işleyicisi genişletilerek `world: "MAIN"` içinde `window.Roblox.GameLauncher.joinMultiplayerGame(Number(placeId))` çağrılır `[doğrulandı: background.js:336-347]` `[doğrulanmadı: canlı roblox.com sayfasında `joinMultiplayerGame` metot imzası çalıştırılmadı]`; başarısız olursa geri dönüş olarak `roblox://experiences/start?placeId={placeId}` derin bağlantısı açılır `[doğrulandı: https://create.roblox.com/docs/production/promotion/share-links]` `[doğrulandı: js/serverlist.js:118-120]`.
       - Eklenti `popup.html` içinden: `popup.js`'deki arkadaşa katılma deseniyle (`#rbxs-join=...`) `https://www.roblox.com/games/{placeId}#rbxs-play={placeId}` sekmesi açılıp `js/serverlist.js` tarafından otomatik başlatılır veya doğrudan `roblox://experiences/start?placeId={placeId}` tetiklenir `[doğrulandı: popup.js:105]` `[doğrulandı: js/serverlist.js:327-332]`.

  - **B. Özel Sunucuları (Private Servers) Listeleme ve Tek Tıkla Katılma**
    1. **Oyun sayfasında (`js/serverlist.js` içinde sekme/bölüm olarak):** `GET https://games.roblox.com/v1/games/{placeId}/private-servers?limit=100&sortOrder=Desc` (`credentials: "include"`) çağrılır `[doğrulandı: https://games.roblox.com/docs]`; yanıt kullanıcının o `placeId` için erişebildiği özel sunucuları `data[]` dizisinde (`vipServerId` / `id`, `name`, `accessCode`, `owner`, `playing`, `maxPlayers`, `players`) döndürür ve arkadaşlara ait özel sunucularda `accessCode` alanının doğrudan dolu gelip gelmediği veya ek `GET https://games.roblox.com/v1/vip-servers/{vipServerId}` çağrısı gerekip gerekmediği canlı oturumda test edilmelidir `[doğrulanmadı: kimlik doğrulamalı canlı istek atılmadığı için yanıt şeması ve `accessCode` alanı canlı oturumda doğrulanmadı]`.
    2. **Tüm oyunlar genelinde özel sunucular:** `GET https://games.roblox.com/v1/private-servers/my-private-servers` (veya envanter sekmesinin kullandığı iç uç nokta) dokümantasyon özetlerinde geçmektedir ancak resmi Open Cloud dışı iç uç nokta olduğu için yanıt şeması ve aktifliği canlı oturumda doğrulanmamıştır `[doğrulanmadı: canlı Roblox oturumunda uç nokta yanıtı test edilmedi]`.
    3. **Özel sunucuya tek tıkla katılma:**
       - `world: "MAIN"` üzerinden `window.Roblox.GameLauncher.joinPrivateGame(Number(placeId), accessCode, linkCode)` çağrılır `[doğrulandı: background.js:339-346]` `[doğrulanmadı: canlı roblox.com sayfasında `joinPrivateGame` metot imzası çalıştırılmadı]`.
       - Geri dönüş (fallback) derin bağlantısı olarak `roblox://experiences/start?placeId={placeId}&accessCode={accessCode}` (veya davet linki kodu varsa `&linkCode={linkCode}`) kullanılır `[doğrulandı: https://create.roblox.com/docs/production/promotion/share-links]`.

- **Riskler (Roblox ToS dahil)**
  - **Roblox ToS:** Kullanıcının kendi tıklamasıyla kendi favori oyununa veya zaten erişim izni olan özel sunucusuna resmi `GameLauncher` / `roblox://` protokolüyle katılması ToS ile uyumludur; otomatik sniper/bot davranışı içermez (mevcut `js/serverlist.js` ve `popup.js` arkadaşa katılma özelliğiyle aynı mekanizma) `[doğrulandı: js/serverlist.js:115-130]` `[doğrulandı: popup.js:101-107]`.
  - **Gizlilik / Oturum:** Özel sunucu listesi oturum çerezi gerektirir; çerez engelliyse (ör. Brave kalkanları) boş döner veya 401 verir `[doğrulandı: background.js:317]`.
  - **İstek Sınırı (429):** `games.roblox.com/v1/games/{placeId}/private-servers` uç noktası da `servers/Public` ile aynı hız sınırlarına tabidir; sekme açıldığında tek sefer çekilip önbelleklenmelidir `[doğrulandı: js/serverlist.js:50-58]`.

- **Efor**
  - Favori oyunlar (`popup.js` yeni sekme veya `js/quick.js` `Ctrl+K` boş arama ekranı + `#rbxs-play`): Düşük (1 gün).
  - Oyun sayfasında özel sunucular (`js/serverlist.js` + `background.js` `joinPrivateGame` desteği): Düşük-Orta (1-1.5 gün).

- **Öneri**
  - **İki aşamalı uygulanmalı:**
    1. Hemen: Favori oyunları `Ctrl+K` (`js/quick.js` arama kutusu boşken "Pages" üstünde) ve/veya `popup.html` içinde listeleyip tek tıkla `joinMultiplayerGame(placeId)` ile başlatma eklenmeli `[doğrulandı: js/quick.js:110]` `[doğrulandı: popup.js:369]`.
    2. Hemen ardından (canlı oturumda `accessCode` alanı doğrulandıktan sonra): `js/serverlist.js` paneline "Özel sunucular" filtresi/sekmesi eklenip `GET /v1/games/{placeId}/private-servers` + `joinPrivateGame` bağlanmalı. Genel (oyunlar arası) özel sunucu listesi ise uç nokta canlıda doğrulanana kadar bekletilmelidir.

---

## 5. Firefox MV3 Portu: Bu Kod Tabanında Tam Olarak Neler Kırılır?

- **Yapılabilir mi?**
  - Evet. Derleme adımı (build step) ve harici bağımlılık (`webextension-polyfill`) eklemeden, **tek kod tabanı ve tek `manifest.json`** ile hem Chrome hem Firefox desteklenebilir `[doğrulandı: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background]`.

- **Nasıl? (Bu kod tabanında kırılan noktalar ve kesin çözümleri)**

  1. **`manifest.json` Kırılmaları**
     - **`background.service_worker` (KESİN KIRILIR):** `manifest.json` şu an yalnızca `"background": { "service_worker": "background.js" }` tanımlıyor `[doğrulandı: manifest.json:20-22]`. Firefox MV3 arka plan Service Worker'larını desteklemez; `"scripts"` dizisine (Event Page) ihtiyaç duyar ve aksi halde eklentiyi arka plansız yükler / `addons-linter` hatası verir `[doğrulandı: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background]`. Çözüm: `"background"` içine hem `"service_worker": "background.js"` hem `"scripts": ["js/settings.js", "js/i18n.js", "background.js"]` birlikte yazılmalıdır (Chrome 121+ `"scripts"` anahtarını yoksayıp `service_worker` çalıştırır, Firefox ise `service_worker`'ı yoksayıp `scripts` çalıştırır) `[doğrulandı: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background]`.
     - **`browser_specific_settings.gecko.id` eksikliği (`chrome.storage.sync` KESİN KIRILIR):** `manifest.json` içinde `browser_specific_settings` yoktur `[doğrulandı: manifest.json:1-91]`. Firefox'ta `storage.sync` API'si eklenti kimliğine (`gecko.id`) zorunlu olarak bağlıdır; bu anahtar olmadan geçici yüklemede (`about:debugging`) bile `chrome.storage.sync` çağrıları hata verir ve AMO imzalaması yapılamaz `[doğrulandı: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/sync]`. Kod tabanında `chrome.storage.sync` `background.js`, `popup.js`, `options.js`, `js/bridge.js`, `js/i18n.js`, `js/profile.js` ve `js/pet3d.js` içinde yoğun biçimde kullanılmaktadır `[doğrulandı: js/bridge.js:5]` `[doğrulandı: popup.js:265]`.
     - **`data_collection_permissions` (AMO gönderimi):** Firefox AMO güncel şemasında `browser_specific_settings.gecko.data_collection_permissions` (veri toplanmadığının beyanı: `{ "required": ["none"] }`) tanımlanması önerilir/istenir `[doğrulandı: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings]`.
     - **`minimum_chrome_version`:** Firefox `manifest.json:90` satırındaki `"minimum_chrome_version": "111"` alanını desteklemez (konsolda uyarı basıp yoksayar); Firefox için ayrıca `browser_specific_settings.gecko.strict_min_version` eklenmelidir `[doğrulandı: manifest.json:90]` `[doğrulandı: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings]`.
     - **`host_permissions` izin onayı:** `manifest.json:15-19` içindeki `*://*.roblox.com/*` ve `rolimons.com` izinleri Firefox 127 öncesinde kurulumda otomatik verilmiyordu; Firefox 127+ ile kurulum ekranında sorulmaktadır, ancak kullanıcı Firefox eklenti menüsünden alan adı iznini sonradan kapatabilir `[doğrulandı: manifest.json:15-19]` `[doğrulandı: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/host_permissions]`.
     - **Paketleme betiği (`scripts/pack.mjs` KESİN KIRILIR):** `scripts/pack.mjs` WinRAR ile `.rar` arşivi üretmekte ve `-apRBXstacked` bayrağıyla dosyaları kök yerine `RBXstacked/` alt klasörüne koymaktadır `[doğrulandı: scripts/pack.mjs:21-26]`. Firefox AMO (ve Chrome Web Store) yalnızca kök dizininde `manifest.json` bulunan `.zip` (veya `.xpi`) kabul eder `[doğrulandı: https://extensionworkshop.com/documentation/publish/package-your-extension/]`.

  2. **`world: "MAIN"` Durumu**
     - Kod tabanında iki yerde kullanılır:
       1. `manifest.json:82`: `https://www.roblox.com/*avatar*` üzerinde `js: ["js/settings.js", "content.js"]`, `css: ["panel.css"]`, `"world": "MAIN"` `[doğrulandı: manifest.json:72-84]`.
       2. `background.js:339`: `chrome.scripting.executeScript({ target: ..., world: "MAIN", func: ... })` ile `window.Roblox.GameLauncher.joinGameInstance` çağrısı `[doğrulandı: background.js:336-347]`.
     - Firefox **128** sürümünden itibaren hem `manifest.json` `content_scripts[].world: "MAIN"` hem de `scripting.executeScript({ world: "MAIN" })` tam olarak desteklenmektedir `[doğrulandı: https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases/128]`.
     - Dikkat edilecek nokta: `manifest.json:79-82` içinde `world: "MAIN"` kaydına `"css": ["panel.css"]` eklenmiştir `[doğrulandı: manifest.json:79-82]`. Firefox 128+ üzerinde `world: "MAIN"` tanımlı içerik betiği bloğundaki `css` dizisinin sorunsuz enjekte edilip edilmediği canlı Firefox'ta doğrulanmalıdır (alternatif olarak `panel.css` güvenle ISOLATED bloğa veya ayrı bir `content_scripts` kaydına taşınabilir) `[doğrulanmadı: Firefox 128+ üzerinde `world: "MAIN"` ile `css` kombinasyonu canlı test edilmedi]`.

  3. **Service Worker vs Background Scripts (Event Page) Farkları**
     - **`importScripts` (KESİN KIRILIR):** `background.js:2` satırındaki `importScripts("js/settings.js", "js/i18n.js");` çağrısı yalnızca `WorkerGlobalScope` içinde vardır; Firefox Event Page (`window` ortamı) içinde `ReferenceError: importScripts is not defined` hatası fırlatarak arka plan betiğini tamamen çökertir `[doğrulandı: background.js:2]` `[doğrulandı: https://developer.mozilla.org/en-US/docs/Web/API/WorkerGlobalScope/importScripts]`. Çözüm: `manifest.json` içinde `"scripts": ["js/settings.js", "js/i18n.js", "background.js"]` sırasıyla yüklemek ve `background.js:2` satırını `if (typeof importScripts === "function") importScripts("js/settings.js", "js/i18n.js");` şeklinde korumaya almaktır.
     - **`chrome.notifications.create` içinde `priority: 1` (KIRILMA / ŞEMA RİSKİ):** `background.js:102` satırı `{ type: "basic", iconUrl: "icon128.png", title, message, priority: 1 }` göndermektedir `[doğrulandı: background.js:102]`. MDN'e göre Firefox `NotificationOptions` içinde yalnızca `type: "basic"`, `title`, `message`, `iconUrl` özelliklerini destekler; `priority` desteklenmez `[doğrulandı: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/notifications/NotificationOptions]`. Firefox sürümüne göre `priority` yoksayılabilir veya şema doğrulama hatası üretebilir; seçenek nesnesinden kaldırılması veya yalnızca Chromium'da eklenmesi en güvenli yoldur `[doğrulanmadı: güncel Firefox sürümünde `priority` alanının hata mı fırlattığı yoksa sessizce mi yoksayıldığı canlı test edilmedi]`.
     - **30 saniyelik alarm ve oynama süresi sayacı (`TICK_MIN = 0.5`):** `background.js:14-15` alarmı `periodInMinutes: 0.5` ile kurmakta ve `background.js:133, 139` her tetiklemede oynama süresine sabit `TICK_MIN` (`0.5` dk) eklemektedir `[doğrulandı: background.js:14-15]` `[doğrulandı: background.js:133]` `[doğrulandı: background.js:139]`. Tarayıcı arka plan daraltması (throttling) nedeniyle alarm 30 sn'den geç tetiklenirse sabit `0.5` dk eklemek süreyi eksik sayar (son tetikleme zaman farkı `Date.now() - lastTick` ile hesaplamak daha sağlamdır) `[doğrulandı: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/alarms/create]`.
     - **Sağ tık "Copy ID" pano yazımı (`navigator.clipboard.writeText`):** `background.js:32-44` içinde `contextMenus.onClicked` dinleyicisi önce `await chrome.storage.sync.get("copyId")` bekleyip sonra `chrome.scripting.executeScript` ile sayfa içinde `navigator.clipboard.writeText(id)` çalıştırmaktadır `[doğrulandı: background.js:32-44]`. `await` sonrasında geçici kullanıcı etkileşimi (transient user activation) düşebildiği için Firefox'ta sayfa içi `navigator.clipboard.writeText` reddedilebilir; `clipboardWrite` izni eklemek veya `copyId` değerini bellekte hazır tutup `await` olmadan çağırmak gerekir `[doğrulanmadı: Firefox'ta `await` sonrası `executeScript` pano yazımı canlı test edilmedi]`.
     - **Arka plan / Popup çerezli `fetch` ve `Origin: moz-extension://`:** `background.js:49, 55` ve `popup.js:43, 68` `credentials: "include"` ile `*.roblox.com` API'lerine `GET`/`POST` atmaktadır `[doğrulandı: background.js:49-60]` `[doğrulandı: popup.js:43]` `[doğrulandı: popup.js:68]`. Firefox'un Gelişmiş İzleme Koruması (Total Cookie Protection) ve `POST` isteklerinde gönderilen `Origin: moz-extension://<uuid>` başlığının Roblox CSRF/CORS katmanı tarafından `chrome-extension://` gibi kabul edilip edilmediği canlı oturumda test edilmelidir `[doğrulanmadı: Roblox sunucularının `Origin: moz-extension://` POST isteklerine yanıtı canlı test edilmedi]`.

  4. **`chrome.*` Promise ve Callback Uyumu**
     - Kod tabanı `chrome.*` çağrılarında hem `await` / `.then()` (Promise) hem de klasik callback stilini karışık kullanmaktadır:
       - Promise stili: `chrome.storage.sync` / `local` / `session` (`background.js:34, 72, 84`, `popup.js:63`, `options.js:13`, `js/achievements.js:58`, `js/itempage.js:12`, `js/outfits.js:4`, `js/profile.js:199`, `js/theme.js:68`), `chrome.tabs.query` / `sendMessage` (`background.js:103-105`), `chrome.scripting.executeScript` (`background.js:329-349`), `chrome.runtime.sendMessage` (`js/pet3d.js:23`) `[doğrulandı: background.js:34]` `[doğrulandı: background.js:72]` `[doğrulandı: background.js:103-105]` `[doğrulandı: background.js:329-349]` `[doğrulandı: js/pet3d.js:23]`.
       - Callback stili: `chrome.storage.sync.get` (`background.js:4`, `js/bridge.js:5`, `js/i18n.js:32`, `popup.js:38`), `chrome.storage.local.get` (`popup.js:26`), `chrome.alarms.get` (`background.js:30`), `chrome.runtime.sendMessage` (`js/common.js:218`, `js/serverlist.js:123`, `popup.js:193, 360`) `[doğrulandı: background.js:4]` `[doğrulandı: background.js:30]` `[doğrulandı: js/bridge.js:5]` `[doğrulandı: js/common.js:218]` `[doğrulandı: js/serverlist.js:123]`.
     - **Firefox MV3 davranışı:** Firefox MV2'de `chrome.*` yalnızca callback desteklerken, **Firefox 109 (MV3)** ile birlikte `chrome.*` ad alanı callback verilmediğinde **native Promise döndürür**, callback verildiğinde ise callback çalıştırır `[doğrulandı: https://extensionworkshop.com/documentation/develop/manifest-v3-migration-guide/]`. Ayrıca `background.js:304-350` içindeki `chrome.runtime.onMessage` dinleyicisi `sendResponse` + senkron `return true;` desenini kullandığından hem Chrome hem Firefox ile uyumludur `[doğrulandı: background.js:304-350]`. Dolayısıyla `browser.*` veya polyfill göçüne gerek yoktur.

  5. **Minimum Sürümler**
     - **Firefox minimum sürüm: `128.0`** (`browser_specific_settings.gecko.strict_min_version: "128.0"`).
       - Gerekçe zinciri: MV3 + `chrome.*` Promise desteği Firefox 109 `[doğrulandı: https://extensionworkshop.com/documentation/develop/manifest-v3-migration-guide/]`, `storage.session` (`background.js:72, 147, 287`) Firefox 115 `[doğrulandı: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/session]`, kurulumda `host_permissions` onayı Firefox 127 `[doğrulandı: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/host_permissions]`, `world: "MAIN"` (`manifest.json:82`, `background.js:339`) **Firefox 128** `[doğrulandı: https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases/128]`. (Firefox ESR 128+ da bu sürümü karşılar.)
     - **Chrome minimum sürüm: `"121"`** (`manifest.json:90` şu an `"111"` `[doğrulandı: manifest.json:90]`).
       - Gerekçe: Tek bir `manifest.json` içinde `"background": { "service_worker": "background.js", "scripts": [...] }` kullanıldığında Chrome 120 ve altı `"scripts"` anahtarını hata sayıp eklentiyi yüklemeyi reddeder; Chrome 121+ ise uyarı verip sorunsuz yükler `[doğrulandı: https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background]`.

- **Riskler (Roblox ToS dahil)**
  - **Roblox ToS:** Tarayıcı uyumluluk portunun Roblox ToS üzerinde ek bir etkisi yoktur (aynı kullanıcı etkileşimli istekler) `[doğrulandı: PRIVACY.tr.md:21]`.
  - **Teknik Riskler:** Firefox'un sıkı çerez izolasyonu veya `Origin: moz-extension://` başlığı arka plan `POST` isteklerini (`presence.roblox.com`, `catalog.roblox.com`) etkileyebilir; ayrıca kullanıcının Firefox'ta `*://*.roblox.com/*` iznini manuel kapatması durumunda içerik betikleri/arka plan istekleri sessizce başarısız olabilir `[doğrulanmadı: Firefox canlı oturum testi yapılmadı]`.

- **Efor**
  - Düşük (0.5 - 1 gün):
    1. `manifest.json`: `background.scripts` eklenmesi, `minimum_chrome_version`'ın `"121"` yapılması, `browser_specific_settings.gecko` (`id`, `strict_min_version: "128.0"`, `data_collection_permissions`) eklenmesi.
    2. `background.js`: Satır 2'de `typeof importScripts === "function"` kontrolü, satır 102'de `priority` alanının temizlenmesi, satır 32-44'te `copyId` değerinin önbellekten senkron okunması.
    3. `scripts/pack.mjs`: Kök dizinde `manifest.json` içeren `.zip` üretimi eklenmesi ve canlı Firefox 128+ üzerinde duman testi (smoke test).

- **Öneri**
  - **Kesinlikle yapılmalı (yüksek getiri / çok düşük efor).** Kod tabanı zaten düz JS ve MV3 Promise tabanlı yazıldığı için 10-15 satırlık cerrahi değişiklik ve `.zip` paketleme güncellemesiyle tek kod tabanından Firefox 128+ ve Chrome 121+ birlikte hedeflenebilir.
