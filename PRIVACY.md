# Privacy Policy

**English** · [Türkçe](PRIVACY.tr.md)

Last updated: December 11, 2026

RBXstacked is a browser extension. It has no server of its own; it does not collect, sell or share any personal data.

## Stored in your browser

- Settings, watched friends and your wishlist (item type, ID and target price): `chrome.storage.sync`. If Chrome sync is on, these move to your other devices through your Google account.
- Playtime, saved outfits, price data, remote feature flags and your uploaded background: `chrome.storage.local`, on this device only.
- Page caches (profile stats, 3D avatar model): the browser's session and cache storage.

All of this is deleted when you remove the extension. You can make your own backup with "Export" on the settings page.

## Connections

| Address | Why | What is sent |
| --- | --- | --- |
| `*.roblox.com`, `*.rbxcdn.com` | All features of the extension | The same requests Roblox's own site makes with your Roblox session |
| `api.rolimons.com`, `www.rolimons.com` | Limited values | No personal data; a public value list is downloaded |
| `open.er-api.com` | Robux → cash exchange rate (only if a currency other than USD is chosen) | No personal data |
| `raw.githubusercontent.com` | New version check (can be turned off in settings) and remote feature disable list (`flags.json`) | No personal data |

Your Roblox password, cookies and session are never sent to any address other than Roblox.

## Contact

Open an issue on GitHub: https://github.com/featurecan/RBXstacked/issues
