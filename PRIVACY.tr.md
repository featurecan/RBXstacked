# Gizlilik Politikası

[English](PRIVACY.md) · **Türkçe**

Son güncelleme: 11 Aralık 2026

RBXstacked bir tarayıcı eklentisidir. Kendi sunucusu yoktur; hiçbir kişisel veriyi toplamaz, satmaz ya da üçüncü kişilerle paylaşmaz.

## Tarayıcında saklananlar

- Ayarlar, takip ettiğin arkadaşlar ve istek listesi (item türü, ID ve hedef fiyat): `chrome.storage.sync`. Chrome senkronu açıksa Google hesabın üzerinden diğer cihazlarına taşınır.
- Oynama süresi, kayıtlı kıyafetler, fiyat bilgileri, uzak özellik bayrakları ve yüklediğin arka plan: `chrome.storage.local`, sadece bu cihazda.
- Sayfa önbellekleri (profil istatistikleri, 3D avatar modeli): tarayıcının oturum ve önbellek depolaması.

Eklentiyi kaldırdığında bunların hepsi silinir. Ayarlar sayfasındaki "Dışa aktar" ile kendi yedeğini alabilirsin.

## Bağlanılan adresler

| Adres | Neden | Giden bilgi |
| --- | --- | --- |
| `*.roblox.com`, `*.rbxcdn.com` | Eklentinin tüm özellikleri | Roblox oturumunla, Roblox'un kendi sitesinde yaptığı isteklerin aynısı |
| `api.rolimons.com`, `www.rolimons.com` | Limited değerleri | Hiçbir kişisel bilgi; herkese açık değer listesi indirilir |
| `open.er-api.com` | Robux → nakit kuru (sadece USD dışı para birimi seçilirse) | Hiçbir kişisel bilgi |
| `raw.githubusercontent.com` | Yeni sürüm kontrolü (ayarlardan kapatılabilir) ve uzak özellik kapatma listesi (`flags.json`) | Hiçbir kişisel bilgi |

Roblox şifren, çerezlerin ya da oturum bilgilerin Roblox dışındaki hiçbir adrese gönderilmez.

## İletişim

Sorular için GitHub'da issue açabilirsin: https://github.com/featurecan/RBXstacked/issues
