# RBXstacked

**English** · [Türkçe](README.tr.md)

A free browser extension for Roblox. Paged server list, trade values, profile badges, a liquid glass theme, your 3D avatar walking around the page, and lots of small features that make Roblox easier to use.

Works in Chrome, Brave, Edge, other Chromium-based browsers, and Firefox (140+). Available in English and Turkish.

![Profile page: badges, stats, glass theme and background](docs/profile.png)

## Install

The extension isn't on the Chrome Web Store or Firefox Add-ons yet, so it's installed manually:

### Chrome, Brave, Edge

1. On this page, use **Code → Download ZIP** and extract it to a folder.
2. Open the extensions page: `chrome://extensions` (Brave: `brave://extensions`, Edge: `edge://extensions`).
3. Turn on **Developer mode** in the top right.
4. Click **Load unpacked** and pick the extracted folder (the one with `manifest.json` in it).

To update, extract the new version into the same folder and press the reload (↻) button on the extensions page. The popup tells you when a new version is out.

### Firefox (140+)

1. Download and extract the ZIP as above (or download `RBXstacked-firefox-<version>.zip` from Releases).
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on...** and pick `manifest.json` inside the extracted folder (or the Firefox `.zip` file).

Temporary add-ons stay loaded until Firefox is closed.

## Features

### Server list

![Server list](docs/servers.png)

- Paged server list on game pages: player count, fill bar, ping and FPS
- Sort by most full, most empty, lowest ping or highest FPS (across up to 500 servers), hide full servers
- **Random join**, go back to your last server
- A shareable **Link** for every server: whoever clicks it joins the same server
- Like ratio (likes / dislikes), total visits, active players and last update on game pages, refreshed live

### Profile and badges

![Badges](docs/badges.png)

- Badges on every profile. Tiers: Bronze, Silver, Gold, Diamond.
  - For everyone: Veteran (account age), Collector (limited value), Badge hunter, Creator (game visits), Group leader, Famous (followers), Social (friends), Subscriber (Roblox Plus / Premium), Verified.
  - On your own profile: Gamer (hours played), Explorer (different games), Consistent (days in a row), Bargain hunter (price alerts caught).
- Profile stats: account age, status, avatar value, limiteds with RAP and Rolimons value, groups, games, past names, who they're playing with, mutual friends
- Notifications when a friend joins a game (watched friends or all friends), playtime tracking per game

### Market and trading

- Rolimons value on every limited in trades, both offers' totals and your gain or loss
- Warnings for projected and hyped items, and a confirmation before you send or accept a trade that loses more than 10% value
- Notification when a new trade offer arrives
- Hover preview for items with price, value, demand, trend and a price history chart
- Wishlist and price alerts: notified when an item goes on sale, drops in price or hits your target. Synced across your devices.
- Items you own are marked in the catalog; sales and dates on item pages
- Approximate cash value next to Robux prices, in USD, EUR, TRY and more
- Robux summary panel on the Transactions page showing earned and spent Robux over day, week, month and year

### Theme and background

![Appearance settings](docs/options.png)

- Three themes: Roblox default, AMOLED black, Liquid glass
- Glass color (dark, light, custom), opacity and blur
- Preset backgrounds or your own image, GIF or video (up to 15 MB)
- Accent color: Roblox's blue buttons turn into your color
- Share your theme with a code

### Page buddies

- Your **3D avatar** walks around the page: walks, runs, sits, sleeps and does emotes
- Grab, drag and throw it. It climbs on cards and images and sits on their edges swinging its legs.
- Right-click for emotes. Double-click an empty spot to call it.
- It tells you with a speech bubble when a friend joins a game, a trade offer arrives or a price alert hits, with a **Join** button
- A pixel cat and a ladybug are available too. The cat follows your avatar.
- Respects your system's "reduce motion" setting

The 3D avatar needs you to be logged in to Roblox.

### Quick search

![Ctrl+K quick search](docs/search.png)

Press **Ctrl+K** on any Roblox page to search games, limiteds, users and pages, or launch your favorite games in one click when the search box is empty.

### Avatar and interface

- Avatar stacking: wear accessories on top of each other
- A tool panel under your character in the avatar editor:
  - Worn: every item you're wearing with its price, the outfit's total Robux value, click to remove
  - Scale: height, width, head, proportion and body type sliders
  - Fine tune: position, rotation and size of each accessory
  - Skin color: any color, separately for each body part
- Unlimited outfit saving, wearing and sharing by link
- Hide ads, keep the left menu open, minimize chat
- Hide games on Home, Charts/Discover and Search by title keyword or place/universe ID
- Exact Robux count, compact badge stats, fast user search
- Copy IDs from the right-click menu
- Back up, restore or reset all settings

### Popup

<img src="docs/popup.png" width="300" alt="Extension popup">

Which friend is in which game (join them in one click), your favorite games with one-click join, your playtime, your wishlist and all settings in one place. Every feature can be turned on and off separately.

## Privacy

- RBXstacked has no server of its own. Your settings and data like playtime and wishlist stay in your browser.
- The extension only talks to Roblox (`roblox.com` and Roblox's image servers) and to Rolimons (`rolimons.com`) for trade values. If you choose a currency other than USD it fetches exchange rates from `open.er-api.com`, and it checks GitHub for new versions; no personal data is sent to either.
- Your password and Roblox session are never sent anywhere else.
- Details: [PRIVACY.md](PRIVACY.md)

## Development

```
npm run check                      # syntax check for all scripts
npm test                           # tests
npm run pack -- 1.14.0             # bump version, check, test, build RAR & ZIPs
npm run pack -- 1.14.0 --release   # same, plus create a GitHub release from CHANGELOG.md
```

Translations live in `js/i18n.js`: the code uses English text, `RBX_TR` maps it to Turkish. Changelog: [CHANGELOG.md](CHANGELOG.md)

## Notes

- RBXstacked is not affiliated with Roblox Corporation. Roblox is a registered trademark of Roblox Corporation.
- The 3D avatar uses [three.js](https://threejs.org) (MIT license, `lib/three-LICENSE.txt`).
