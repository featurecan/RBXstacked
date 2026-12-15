# RBXstacked

[English](README.md) · **Türkçe**

Roblox için ücretsiz bir tarayıcı eklentisi. Sayfalı server listesi, profil rozetleri, cam (liquid glass) tema, sayfada gezen 3D avatarın ve Roblox'u daha rahat kullanmak için bir sürü küçük özellik.

Chrome, Brave, Edge, diğer Chromium tabanlı tarayıcılar ve Firefox (140+) ile çalışır.

![Profil sayfası: rozetler, istatistikler, cam tema ve arka plan](docs/profile.png)

## Kurulum

Eklenti henüz Chrome Web Store ya da Firefox Add-ons'ta yok, elle yükleniyor:

### Chrome, Brave, Edge

1. Bu sayfada **Code → Download ZIP** ile indir ve bir klasöre çıkar.
2. Tarayıcıda eklentiler sayfasını aç: `chrome://extensions` (Brave: `brave://extensions`, Edge: `edge://extensions`).
3. Sağ üstten **Geliştirici modu**nu aç.
4. **Paketlenmemiş öğe yükle** butonuna bas ve çıkardığın klasörü seç (içinde `manifest.json` olan klasör).

Güncellemek için yeni sürümü aynı klasöre çıkarıp eklentiler sayfasında eklentinin yenile (↻) butonuna basman yeterli.

### Firefox (140+)

1. Yukarıdaki gibi ZIP'i indirip bir klasöre çıkar (ya da Releases sayfasından `RBXstacked-firefox-<sürüm>.zip` dosyasını indir).
2. `about:debugging#/runtime/this-firefox` adresini aç.
3. **Geçici eklenti yükle...** (**Load Temporary Add-on...**) butonuna bas ve çıkardığın klasördeki `manifest.json` dosyasını (ya da Firefox `.zip` dosyasını) seç.

Geçici eklentiler Firefox kapatılana kadar açık kalır.

## Özellikler

### Server listesi

![Server listesi](docs/servers.png)

- Oyun sayfasında sayfalı server listesi: oyuncu sayısı, doluluk çubuğu, ping ve fps
- En dolu / en boş sıralama, dolu serverları gizleme
- **Rastgele katıl**, son girdiğin servera geri dön
- Her server için paylaşılabilir **Link**: linke tıklayan kişi aynı servera katılır
- Oyun sayfasında beğeni oranı, toplam ziyaret, aktif oyuncu ve son güncelleme

### Profil ve rozetler

![Rozetler](docs/badges.png)

- Her profilde rozetler. Seviyeler: Bronz, Gümüş, Altın, Elmas.
  - Herkes için: Kıdemli (hesap yaşı), Koleksiyoncu (limited değeri), Rozet avcısı, Yapımcı (oyun ziyareti), Grup lideri, Ünlü (takipçi), Sosyal (arkadaş), Abone (Roblox Plus / Premium), Doğrulanmış.
  - Kendi profilinde ayrıca: Oyuncu (oynama saati), Kaşif (farklı oyun), İstikrarlı (üst üste gün), Fırsatçı (yakalanan fiyat alarmı).
- Rozet listesinde kilitli rozetler ve bir sonraki seviyeye ilerleme çubuğu
- Profil istatistikleri: hesap yaşı, durum, avatar değeri, limited sayısı ve RAP, grup ve oyun sayısı, kimlerle oynadığı
- Arkadaşın oyuna girince bildirim, oyun başına oynama süresi takibi

### Tema ve arka plan

![Görünüm ayarları](docs/options.png)

- Üç tema: Roblox varsayılanı, AMOLED siyah, Liquid glass
- Cam rengi (koyu, açık, özel), opaklık ve bulanıklık ayarı
- Hazır arka planlar ya da kendi resmin, GIF'in veya videon (15 MB'a kadar)
- Vurgu rengi: Roblox'un mavi butonları seçtiğin renge döner
- Yazılar cam rengine göre otomatik koyu ya da açık olur

### Sayfada gezenler

- **3D avatarın** sayfada dolaşır: yürür, koşar, oturur, uyur, emote yapar
- Tutup sürükleyebilir, fırlatabilirsin. Kartların ve resimlerin üstüne tırmanır, kenarlarında bacaklarını sallayarak oturur.
- Sağ tık menüsünden emote seç. Boş bir yere çift tıklarsan oraya gelir.
- Arkadaşın oyuna girince ya da fiyat alarmı tutunca konuşma balonuyla haber verir, **Katıl** butonuyla direkt girersin
- Gece daha çok uyur, esner
- Piksel kedi ve uğur böceği de açılabilir. Kedi avatarın peşinden gider.

3D avatar için Roblox'a giriş yapmış olman gerekir.

### Hızlı arama

![Ctrl+K hızlı arama](docs/search.png)

Roblox'un herhangi bir sayfasında **Ctrl+K** ile oyun, kullanıcı ve sayfa ara; aktif oyuncu ve beğeni oranı sonuçlarda görünür, arama kutusu boşken favori oyunlarına tek tıkla katılabilirsin.

### Market ve trade

- Trade sayfalarında her limited'in Rolimons değeri, iki teklifin toplamı ve kâr/zarar
- İstek listesi ve fiyat alarmı: item satışa çıkınca, fiyatı düşünce ya da hedef fiyatına inince bildirim
- Item'ın üstüne gelince önizleme
- Sahip olduğun item'lar katalogda işaretli
- Item sayfasında satış ve tarih bilgisi
- Robux fiyatlarının yanında yaklaşık nakit karşılığı
- İşlemler sayfasında gün, hafta, ay ve yıl için kazanılan ve harcanan Robux özeti

### Avatar ve arayüz

- Avatar stacking: aksesuarları üst üste giyme
- Avatar editöründe karakterin altında araç paneli:
  - Giyilenler: üstündeki her item fiyatıyla, kombinin toplam Robux değeri, tıklayıp çıkarma
  - Boyut: boy, genişlik, kafa, oran ve vücut tipi kaydırıcıları
  - İnce ayar: her aksesuarın yerini, açısını ve boyutunu değiştirme
  - Ten rengi: paletin dışında istediğin renk, vücudun her parçası ayrı
- Sınırsız kıyafet kaydetme, giyme ve link ile paylaşma
- Reklamları gizleme, sol menüyü hep açık tutma, chat'i küçültme
- Oyun gizleme: Ana Sayfa, Listeler/Keşfet ve Arama'da başlık kelimesi ya da yer/evren ID'siyle oyun kartlarını gizleme
- Tam Robux sayısı, kompakt rozet istatistikleri, hızlı kullanıcı arama
- Sağ tık menüsünden ID kopyalama
- Dil: İngilizce ve Türkçe (ayarlardan ya da otomatik)

### Popup

<img src="docs/popup.png" width="300" alt="Eklenti popup'ı">

Hangi arkadaşının hangi oyunda olduğu (tek tıkla yanına katıl), favori oyunların (tek tıkla katıl), oynama süren, istek listen ve tüm ayarlar tek yerde. Her özellik ayrı ayrı açılıp kapatılabilir.

## Gizlilik

- RBXstacked'in kendi sunucusu yok. Ayarların ve oynama süresi, istek listesi gibi veriler sadece tarayıcında saklanır.
- Eklenti yalnızca Roblox'a (`roblox.com` ve Roblox'un resim sunucuları) ve trade değerleri için Rolimons'a (`rolimons.com`) istek atar. USD dışında para birimi seçersen kur için `open.er-api.com`a, yeni sürüm kontrolü için GitHub'a bağlanır; bunlara hiçbir kişisel bilgi gitmez.
- Şifren ya da Roblox oturum bilgilerin başka hiçbir yere gönderilmez.
- Ayrıntılar: [PRIVACY.tr.md](PRIVACY.tr.md)

## Geliştirme

```
npm run check                      # tüm betiklerin sözdizimi
npm test                           # testler
npm run pack -- 1.14.0             # sürümü artır, kontrol et, test et, RAR ve ZIP'leri üret
npm run pack -- 1.14.0 --release   # aynı işlemler + CHANGELOG.md ile GitHub release oluştur
```

Değişiklik geçmişi: [CHANGELOG.md](CHANGELOG.md)

## Notlar

- RBXstacked, Roblox Corporation ile bağlantılı değildir; Roblox, Roblox Corporation'ın tescilli markasıdır.
- 3D avatar görüntüsü için [three.js](https://threejs.org) (MIT lisansı, `lib/three-LICENSE.txt`) kullanılır.
