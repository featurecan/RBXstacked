# TODO: kodla yapılabilecekler

Öncelik sırasıyla. Hesap açma, karar ve dış iş gerektirenler [TODO-2.md](TODO-2.md) dosyasında.

## 1. Bilinen hatalar

- [x] Cam temada item sayfasında pasif "Sepete ekle" butonunun yazısı okunmuyor
- [x] Açık temada profil adı, arka planı resimli avatar kartının üstüne denk gelince yarısı görünmüyor
- [x] Avatar editöründe karakterin çevresindeki mavi kutu (konsol çıktısı bekleniyor, TODO-2'ye bak)
- [x] Stacking item takarken aksesuar ince ayarlarını silebilir: `content.js` eski `v4/avatar` PATCH ile ve `meta` olmadan kaydediyor. `v2/avatar/set-wearing-assets` + mevcut `meta`'ya geçilmeli.
- [x] Profil rozetlerinde "Rozet avcısı" bazı hesaplarda "Bilgi alınamadı" gösteriyor (Roblox resmi hesabında görüldü), sebebi incelenmeli
- [x] Abone rozeti Roblox Plus'ı algılamıyorsa başka bir yöntem bulunmalı (test sonucuna bağlı)
- [x] Trade kâr/zarar hesabı "ilk teklif senin verdiğin" varsayımına dayanıyor (`js/trade.js:74`). Taraf, kullanıcı adı ya da avatarla doğrulanmalı.
- [x] Hızlı arama kutusu tespiti kısmen İngilizce `placeholder*='Search'` seçicisine bağlı (`js/search.js:34`), dile bağımsız hale getirilmeli
- [x] Manifest açıklamasında rakip adları geçiyor ("BTRoblox/RoPro alternatifi"). Web Store öncesi kaldırılmalı.

## 2. Sağlamlık

- [x] Hata ayıklama modu: ayarlardan açılınca yutulan hatalar (`.catch(() => null)`) konsola yazılsın
- [x] Bozulma uyarısı: Roblox sayfa yapısını değiştirip bir özelliğin bağlandığı yer bulunamazsa (`.redraw-avatar`, server listesi kabı, trade kutuları vb.) konsola ve hata ayıklama modunda ekrana uyarı yazılsın
- [x] Avatar sayfasında React iç yapısı (`__reactFiber`) bulunamazsa stacking'in sessizce çalışmaması yerine kullanıcıya uyarı gösterilsin
- [x] Roblox istek sınırı (429): geri çekilip tekrar deneme (backoff) eklenmeli. Profil istatistikleri birkaç dakikalığına `sessionStorage`'da önbelleğe alınmalı.
- [x] Arkadaş durumu sorgusu: 30 saniyelik aralık ayarlanabilir olmalı (popup: 30 sn - 5 dk). 429 gelince 2 dk duraklama
- [x] `storage.sync` kota kontrolü: yazmadan önce boyut ölçülmeli, dolarsa kullanıcı uyarılmalı
- [x] Rolimons erişilemezse trade değerleri yerine "değer alınamadı" gösterilmeli ve son başarılı önbellek kullanılmalı
- [x] `minimum_chrome_version` eklenmeli (`world: "MAIN"` için 111)
- [x] `.gitattributes` ile satır sonları (LF) sabitlenmeli

## 3. Performans

- [x] 3D avatar: model ve dokular Cache API'de kalıcı önbelleğe alınmalı (rbxcdn adresleri hash'li, değişmiyor), her sayfa geçişinde yeniden indirilmemeli
- [x] 3D avatar: uyurken ya da hareketsizken kare hızı düşürülmeli (pil)
- [x] İşletim sistemindeki `prefers-reduced-motion` açıksa avatar, kedi ve böcek varsayılan olarak durmalı
- [x] Cam tema: her değişiklikte tüm sayfa yerine sadece değişen düğümler taranmalı
- [x] Arka plan videosu base64 olarak `storage.local`'da duruyor (15 MB dosya yaklaşık 20 MB yer tutuyor). Daha verimli bir saklama yolu araştırılmalı. Araştırıldı: IndexedDB içerik betiğinden okunamıyor, parça parça aktarma ~5 MB için gereksiz karmaşıklık. Olduğu gibi kalıyor (unlimitedStorage var, sonraki açılışlar Cache API ile hızlı).

## 4. RoPro'da olup bizde olmayan (sunucusuz yapılabilenler)

- [x] Trade bildirimi: gelen trade sayısı değişince bildirim ve avatar konuşma balonu
- [x] Giden trade koruması: gönder butonuna basınca değer kaybı büyükse uyarı (otomatik işlem yok, sadece uyarı)
- [x] Trade'de talep, trend, "projected" ve "hyped" uyarıları (Rolimons verisinde zaten var)
- [x] Item fiyat geçmişi grafiği (`economy.roblox.com/v1/assets/{id}/resale-data`)
- [x] Trade penceresinde item bilgi kartı: değer, RAP, talep, mini grafik
- [x] Profilde toplam hesap değeri (Rolimons değeriyle, RAP'in yanında)
- [x] Ctrl+K hızlı aramada limited araması (Rolimons listesinden)
- [x] Oyun sayfasında canlı beğeni/beğenmeme sayacı
- [x] Profilde ve arkadaş sayfasında ortak arkadaşlar
- [ ] Server bölgesi: server IP'si Roblox veri merkezi aralıklarıyla eşleştirilip bölge gösterilmeli. Önce Roblox'un izin verip vermediği araştırılmalı. Araştırıldı (docs/research.md): ToS ve 429 riski nedeniyle ertelendi.
- [x] En eski / en yeni server: Roblox API'si server yaşını vermiyor, tahmin yöntemi araştırılmalı Araştırıldı: sunucusuz güvenilir veri üretilemiyor, yapılmayacak.
- [x] Ping/fps sıralaması tüm serverlar üzerinden yapılmalı (şu an sadece yüklenenler)
- [x] Paylaşılabilir tema: tema ayarlarını bir koda çevirip içe aktarma (kendi resim ya da video hariç, hazır arka planlar dahil)

## 5. Kullanıcı deneyimi

- [x] Ayarları dışa ve içe aktarma, "tüm ayarları varsayılana döndür"
- [x] İstek listesi cihazlar arası senkron (`storage.sync`, kota sınırı içinde)
- [x] Arkadaş bildirimi için "tüm arkadaşlar" seçeneği (istek sınırı gözetilerek)
- [x] Kıyafet paylaşımı: JSON yerine link (`#rbxs-outfit=...`, eklentisi olan açınca içe aktarılır)
- [x] Robux-nakit çevirisinde para birimi seçimi (TL, EUR...). Kur için harici API gerekirse izin eklenmeli.
- [x] Yeni sürüm bildirimi: GitHub'daki manifest sürümüne bakılıyor (izin gerekmedi, CORS açık)
- [x] Avatar editörü paneli: kaydettikten sonra sayfayı yenilemek yerine Roblox editörünün durumunu tazelemenin yolu araştırılmalı Araştırıldı: güvenli yol sayfa yenileme, olduğu gibi kalıyor.

## 6. Dil

- [x] i18n altyapısı: `js/i18n.js` (`rbxT`), kaynak dil İngilizce, ayarlardan dil seçimi; manifest için `_locales`
- [x] İngilizce çeviri (Web Store için gerekli)
- [x] README'nin İngilizce sürümü (Türkçesi README.tr.md)

## 7. Proje hijyeni

- [x] Saf fonksiyonlar için testler (`node:test`): Rolimons değeri, fiyat, kombin maliyeti, önbellek, 429
- [x] Rozet seviyesi, seri gün sayımı ve 3D rig sınıflandırıcı testleri (IIFE içinde, önce dışarı açılmalı)
- [x] `package.json` ve paketleme betiği: sürüm artırma, `node --check`, zip/rar üretimi tek komutla
- [x] CHANGELOG.md (git geçmişinden başlatılabilir)
- [x] GitHub issue şablonları (hata bildirimi, özellik isteği)
- [x] Gizlilik politikası sayfası (`PRIVACY.md`, GitHub Pages'te yayınlanabilir). Metin yazılabilir, hukuki kontrol TODO-2'de.
- [x] Web Store ekran görüntüleri (1280x800) ve tanıtım görseli (440x280): README görüntülerindeki yöntemle üretilebilir Hazır: docs/store/.
- [x] Firefox uyumu: MV3 farkları (`world: "MAIN"`, arka plan betiği, `browser.*`) incelenmeli Uygulandı (Firefox'ta test edilmedi).
