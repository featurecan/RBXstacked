# Değişiklikler

## 1.15.1
- Ctrl+K ve diğer listelerde sonuca tıklayınca açılmıyordu, düzeltildi

## 1.15.0
- İşlemler sayfasında gün / hafta / ay / yıl için kazanılan ve harcanan Robux özeti (nakit karşılığı ayarıyla uyumlu)
- Oyun gizleme: Ana Sayfa, Listeler/Keşfet ve Arama'da başlığında seçilen kelimeler geçen veya yer/evren ID'si eklenen oyun kartlarını gizle (Ayarlar sayfasından düzenlenir)
- Favori oyunlar hızlı başlatma: Ctrl+K boş aramada ve popup'taki Favoriler sekmesinde favori oyunları tek tıkla Katıl butonuyla listele
- Firefox (140+) desteği: tek kod tabanı ve tek `manifest.json` ile arka plan betiği uyumu ve kök dizinli Firefox `.zip` paketi
- Uzaktan özellik kapatma: Roblox bir özelliği bozarsa güncelleme beklemeden kapatılabilir (`flags.json`)
- `npm run pack`: tüm testler, ZIP çıktısı ve isteğe bağlı GitHub release (`--release`)

## 1.14.0
- İngilizce dil desteği. Kaynak dil artık İngilizce; Türkçe çeviri `js/i18n.js` içinde.
- Popup > Ayarlar > Görünüm: Dil seçimi (Otomatik, English, Türkçe). Otomatik, Roblox sayfasının ya da tarayıcının dilini kullanır.
- Eklenti adı ve açıklaması `_locales` ile iki dilde
- README ve gizlilik politikası İngilizce (Türkçeleri `README.tr.md`, `PRIVACY.tr.md`)
- Tanıtım sayfasından rakip eklenti adları çıkarıldı

## 1.13.1
- Yeni sürüm bildirimi denemesi

## 1.13.0
- İstek listesi cihazlar arası senkron (Chrome hesabı üzerinden)
- Arkadaş bildirimi için "tüm arkadaşlar" seçeneği (ilk 200)
- Kıyafet paylaşımı link ile: link açılınca kıyafet kayıtlara eklenir
- Robux → nakit çevirisinde para birimi seçimi (TRY, EUR, GBP...), günlük kur
- Yeni sürüm kontrolü: GitHub'da yeni sürüm varsa popup'ta gösterilir
- Testler (`npm test`), sözdizimi kontrolü (`npm run check`), paketleme (`npm run pack`)
- CHANGELOG, gizlilik politikası, issue şablonları

## 1.12.0
- Roblox istek sınırında (429) tekrar deneme, hata ayıklama modu, sayfa yapısı değişince uyarı
- Arkadaş kontrol aralığı ayarı, istek sınırında arka plan duraklaması, senkron kota uyarısı
- 3D avatar modeli tarayıcı önbelleğinde, uyurken düşük kare hızı, "hareketi azalt" desteği
- Cam temada daha hafif tarama, buton yazısı okunurluk düzeltmesi
- Trade: taraf tespiti, projected/hyped uyarıları, zararlı trade onayı, yeni teklif bildirimi
- Limited önizlemesinde fiyat grafiği, Ctrl+K'da limited araması
- Profilde ortak arkadaşlar ve Rolimons toplam değer
- Oyun sayfasında canlı beğeni sayacı, ping/FPS sıralaması 500 server üzerinden
- Tema paylaşma kodu, ayarları dışa/içe aktarma, varsayılana döndürme

## 1.11.0
- Avatar editörü paneli: giyilenler ve kombin maliyeti, boyutlar, aksesuar ince ayarı, ten rengi
- Stacking sadece aksesuarlarda; animasyon gibi tek slotlu türler Roblox'a bırakılır
- Abone rozeti (Roblox Plus / Premium)

## 1.10.0
- Avatar konuşma balonuyla haber verir, çift tıkla çağırma, kenarda oturma, gece modu
- Kedi avatarı takip eder
- Profil rozetleri (bronz, gümüş, altın, elmas)

## 1.9.1
- Görünüm sayfası: cam tema, AMOLED, hazır ve kendi arka planın, vurgu rengi
- 3D avatar, birlikte oynayan arkadaşlar, oynama süresi, istek listesi ve fiyat alarmı
- Trade değerleri, item önizleme, kıyafetlerim, Ctrl+K hızlı arama

## 1.4.0
- Server paneli yeniden yazıldı, profil ve oyun istatistikleri, oyundaki arkadaşlar

## 1.0.0
- İlk sürüm: avatar stacking
