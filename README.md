# Pastel Radio 📻

*A soft corner of the dial.* — **Jazz · Classical · Indie · Brazil**

An ad-free, trackless, pastel-toned live internet radio PWA: **212 verified radio stations from 73 countries**, all **HTTPS MP3 / AAC** streams so they play natively in iPhone Safari `<audio>` — no `.m3u`, no mixed content. Browse them as a list or on a **soft pastel world map**.

**Live app:** https://oooisooo.github.io/pastel-radio/
**iPhone:** open in Safari → Share → **Add to Home Screen** to run it like a native app.

---

## Features

- **212 stations worldwide** (verified live, fresh HTTP GET):
  - **Jazz 60** · **Classical 60** · **Indie 50** · **Brazil 42** — across 73 countries and every continent
  - Each genre has its own pastel accent: Jazz butterscotch `#F6D7B8`, Classical lavender `#DCD6F7`, Indie sage `#CDE8DC`, Brazil blush `#F8D0D4`
- **세계 지도 (World Map) view** — toggle `목록 | 세계 지도`
  - Bundled simplified Natural Earth world silhouette (zero external API, works offline in dark twilight too)
  - Every filtered station is a **glowing pastel pin** colored by genre (`#E8A872` / `#9D92DE` / `#6FB99A` / `#E28592`)
  - Nearby pins **cluster** into pastel count badges — tap to zoom in, drag to pan, pinch / wheel / +− buttons to zoom
  - Tapping a pin pops a compact **mini station card** inside the map (name, place, bitrate, ♥, **지금 듣기**) and starts playback right away
  - Region quick jumps: **전체 · 미국 · 유럽 · 브라질 · 한·일**
- **Instant search** — type a station name, city or country (e.g. `seattle`, `japan`, `재즈`) — filters both list and map
- **Region filter chips** — All · US · Canada · Europe · Brazil · LatAm · Korea/Japan · Asia/Oceania · Other (empty regions auto-hide)
- **Favorites** — ♥ toggle on every card, map card, and right inside the mini-player (synced live), persisted in `localStorage`
- **Sticky bottom mini-player** — spinning pastel vinyl disc, ON AIR equalizer, ♥ favorite for the loaded station, Prev / Play-Pause / Next, volume slider + mute, Media Session (lock-screen) controls
- **Sleep timer** — off / 15 / 30 / 60 min; fades the volume out gently; live `mm:ss` countdown
- **Fallback on failure** — if a stream errors or stalls, a toast explains and the player auto-skips to the next station
- **Light & soft-twilight dark mode** — follows the system theme, with a manual toggle
- **PWA** — `manifest.webmanifest`, pastel SVG vinyl icon, maskable icon, apple-touch-icon, offline app-shell service worker (`pastel-radio-v3`)
- Keyboard: `Space` play/pause, `←` / `→` prev/next

## Verified station list (212 / 212 OK)

Verification is a real `GET` per stream: HTTPS, HTTP 200, `audio/*`, first bytes received, `icy-br` recorded — see [`verification.json`](verification.json). Station metadata comes from the public [radio-browser.info](https://www.radio-browser.info/) API; the original 40 hand-picked stations stay first in each genre.

| Genre | Stations | Countries |
| --- | --- | --- |
| **Jazz** | 60 | 50 |
| **Classical** | 60 | 45 |
| **Indie** | 50 | 40 |
| **Brazil** | 42 | 13 |
| **Total** | **212** | **73** |

## Files

```
index.html               app shell (hero, filters, search, list + world map, sticky mini-player)
styles.css               pastel design system (light + twilight dark, responsive)
app.js                   playback engine, filters, search, favorites, sleep timer, map (pan/zoom/cluster/pins)
stations.js              window.PASTEL_STATIONS — 212 verified stations with geo lat/lon
world-map.js             window.PASTEL_WORLD — bundled simplified world silhouette (Natural Earth 110m, public domain)
manifest.webmanifest     PWA manifest
sw.js                    service worker — caches app shell only, never touches streams
icon.svg / icon-*.png    pastel vinyl app icons (incl. maskable + apple-touch-icon)
verification.json        stream verification report (212/212)
```

## Rebuilding the station library

```bash
python3 fetch_world.py      # Radio Browser candidates → raw2/*.json (UA PastelRadioBuilder/1.0)
python3 build_world.py      # filter, dedupe, polite verification, selection → stations.js / data-stations.json
python3 verify_final.py     # fresh final GET verification → verification.json
```

## Run locally

```bash
python3 -m http.server 8080
# open http://localhost:8080/
```

No build step, no dependencies, no analytics.
